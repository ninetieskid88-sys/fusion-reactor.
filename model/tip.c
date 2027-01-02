/* Step 6, second engine: only the tipping, nothing else. A still, balanced, round plasma is given, and this follows small once-round-the-ring changes to it, exp(i n phi) with n = 1 unless told otherwise,
   to first order. Real ion orbits, electrons as a massless fluid, no guesses about small orbits. tag: physics for ions and fields. tag: simplified: electrons, changes stay small.
   Because everything is round, one ion stands for its whole circle. Its weight w says how many extra ions there are where it goes: dw/dt = v.E / T, for ions that start with one temperature and no drift.
   If the whole ion cloud spins like a wheel at rate Om, u = Om r round the axis, then dw/dt = (v - u).(E + u x b) / T: the ions feel the change as seen from the turning wheel.
   Weights are then counted with v - u, the exact mirror of that, and the wheel's own share u d is added on the grid.
   There can be two groups of ions, each with its own temperature and spin: the plasma, and a fast beam. The beam comes last in the list.
   Units: ion orbit at the wall field = 1, time in turns / 2 pi there, speed = ion thermal speed, density peak = 1, field at the wall = 1. */
#include <complex.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef double complex C;
#define API __attribute__((visibility("default")))
#define G 2                                         /* spare cells each side */
#define AT(i, k) (((i) + G) * s->m + (k) + G)

typedef struct {
    int nr, nz, m, n, N, sub, par; double dr, dz, L, R, dt, T, va2, Te, eta, hyp, Om, Tb, Ob, was_in, fed, sg; int Np, n_; C in; long step;
    double *b0r, *b0z, *d0, *n0, *nb, *e0r, *e0z, *j0, *r;    /* the still plasma */
    double *still;                                  /* b0r b0z e0r e0z per cell, packed for the ions */
    C *b[3], *E[3], *J[3], *j[3], *js[3], *je[3], *jb[3], *d, *de, *db, *tmp[3], *t[3], *k[3], *sum[3], *was[3], *q, *sq, *pack, *pack2;
    double *P; C *W; double *c;                     /* ions: r z vr vp vz, weight, how many real ions each stands for */
} S;

static C *cz(S *s) { return calloc(s->n, sizeof(C)); }
static double *dz_(S *s) { return calloc(s->n, sizeof(double)); }

/* Fill the spare cells. ax: sign across the axis. wa: sign across the wall. Ends are joined. */
static void ghost(S *s, C *f, int ax_, int wa) {
    const double ax = ax_ * s->sg;   /* the signs below are written for n = 1. For even n they all swap */
    for (int g = 0; g < G; g++) for (int k = 0; k < s->nz; k++) f[AT(-1 - g, k)] = ax * f[AT(g, k)], f[AT(s->nr + g, k)] = wa * f[AT(s->nr - 1 - g, k)];
    for (int i = -G; i < s->nr + G; i++) for (int g = 0; g < G; g++) f[AT(i, -1 - g)] = f[AT(i, s->nz - 1 - g)], f[AT(i, s->nz + g)] = f[AT(i, g)];
}
static void ghostd(S *s, double *f, int ax, int wa) {
    for (int g = 0; g < G; g++) for (int k = 0; k < s->nz; k++) f[AT(-1 - g, k)] = ax * f[AT(g, k)], f[AT(s->nr + g, k)] = wa * f[AT(s->nr - 1 - g, k)];
    for (int i = -G; i < s->nr + G; i++) for (int g = 0; g < G; g++) f[AT(i, -1 - g)] = f[AT(i, s->nz - 1 - g)], f[AT(i, s->nz + g)] = f[AT(i, g)];
}
#define DR(f, p) ((8 * (f[(p) + m] - f[(p) - m]) - (f[(p) + 2 * m] - f[(p) - 2 * m])) * hr)
#define DZ(f, p) ((8 * (f[(p) + 1] - f[(p) - 1]) - (f[(p) + 2] - f[(p) - 2])) * hz)
/* out = a * curl F, for things that go as exp(i n phi). F's spare cells must be filled. Signs across the axis for exp(i phi): r and phi parts +, z parts -. */
static void curl(S *s, C **F, C **o, double a) {
    const int m = s->m; const double hr = a / 12 / s->dr, hz = a / 12 / s->dz; C *q = s->q;
    for (int i = -G; i < s->nr + G; i++) { double r = (i + .5) * s->dr; for (int k = 0; k < s->nz; k++) q[AT(i, k)] = r * F[1][AT(i, k)]; }
    for (int i = 0; i < s->nr; i++) { double u = 1 / s->r[i]; for (int k = 0; k < s->nz; k++) { int p = AT(i, k);
        o[0][p] = s->in * (a * u) * F[2][p] - DZ(F[1], p); o[1][p] = DZ(F[0], p) - DR(F[2], p); o[2][p] = u * (DR(q, p) - s->in * a * F[0][p]); } }
}
/* The electric field from the magnetic field b, ion density d and ion current j. drag: with friction or not (ions do not feel it). */
static void efield(S *s, C **b, C *d, C **j, C **E, int drag) {
    const int m = s->m; C **J = s->J;
    ghost(s, b[0], 1, -1); ghost(s, b[1], 1, 1); ghost(s, b[2], -1, 1); curl(s, b, J, s->va2);
    if (drag && s->hyp > 0) { ghost(s, J[0], 1, 1); ghost(s, J[1], 1, -1); ghost(s, J[2], -1, -1); }
    for (int i = 0; i < s->nr; i++) for (int k = 0; k < s->nz; k++) { int p = AT(i, k); double u = 1 / s->d0[p], br = s->b0r[p], bz = s->b0z[p], j0 = s->j0[p]; C a = J[0][p] - j[0][p], f = J[1][p] - j[1][p], z = J[2][p] - j[2][p], h = d[p] * u;
        E[0][p] = (f * bz + j0 * b[2][p]) * u - h * (1 + s->Te) * s->e0r[p]; E[1][p] = (z * br - a * bz) * u; E[2][p] = (-f * br - j0 * b[0][p]) * u - h * (1 + s->Te) * s->e0z[p];
        if (drag) for (int c = 0; c < 3; c++) { C *g = J[c]; E[c][p] += s->eta * g[p]; if (s->hyp > 0) E[c][p] -= s->hyp * (g[p + m] + g[p - m] + g[p + 1] + g[p - 1] - 4 * g[p]); }
    }
    ghost(s, E[0], 1, 1); ghost(s, E[1], 1, -1); ghost(s, E[2], -1, -1);
}
/* Move the magnetic field on by one ion step, in small steps. */
static void fields(S *s) {
    double h = s->dt / s->sub; static const double A[4] = {0, .5, .5, 1}, B[4] = {1 / 6., 1 / 3., 1 / 3., 1 / 6.}; size_t z = s->n * sizeof(C);
    for (int q = 0; q < s->sub; q++) { for (int c = 0; c < 3; c++) memcpy(s->was[c], s->b[c], z), memcpy(s->sum[c], s->b[c], z);
        for (int a = 0; a < 4; a++) { for (int c = 0; c < 3; c++) { C *t = s->t[c], *w = s->was[c], *k = s->k[c]; if (a) for (int p = 0; p < s->n; p++) t[p] = w[p] - A[a] * h * k[p]; else memcpy(t, w, z); }
            efield(s, s->t, s->d, s->j, s->E, 1); curl(s, s->E, s->k, 1); for (int c = 0; c < 3; c++) for (int p = 0; p < s->n; p++) s->sum[c][p] -= B[a] * h * s->k[c][p]; }
        for (int c = 0; c < 3; c++) memcpy(s->b[c], s->sum[c], z); }
}
/* Warm electrons push back when squeezed. That push is a pure slope, -Te grad(d / d0), so it never changes the magnetic field. For it to balance the energy books the squeeze has to be
   counted from the ion current on this same grid, not from the ions themselves: squeeze() and warm() are exact mirrors of each other,
   right down to the centre line, where the usual slope formula is not. */
static void squeeze(S *s) {
    if (!(s->Te > 0)) return;
    const int m = s->m; const double hz = 1 / 12. / s->dz; C **j = s->j; for (int i = 0; i < s->nr; i++) for (int k = 0; k < s->nz; k++) { int p = AT(i, k); s->sq[p] -= s->dt * (((i + 1) * (j[0][p + m] + j[0][p]) - i * (j[0][p] + j[0][p - m])) / 2 / s->r[i] + s->in * j[1][p] / s->r[i] + DZ(j[2], p)); }
}
static void warm(S *s) {
    if (!(s->Te > 0)) return;
    const int m = s->m; const double hz = s->Te / 12. / s->dz; C *q = s->q; for (int i = 0; i < s->nr; i++) for (int k = 0; k < s->nz; k++) q[AT(i, k)] = s->sq[AT(i, k)] / s->d0[AT(i, k)];
    ghost(s, q, -1, -1); for (int i = 0; i < s->nr; i++) for (int k = 0; k < s->nz; k++) { int p = AT(i, k); s->E[0][p] -= s->Te * ((i + 1) * (q[p + m] - q[p]) + i * (q[p] - q[p - m])) / 2 / s->r[i]; s->E[1][p] -= s->in * s->Te / s->r[i] * q[p]; s->E[2][p] -= DZ(q, p); }
    ghost(s, s->E[0], 1, 1); ghost(s, s->E[1], 1, -1); ghost(s, s->E[2], -1, -1);
}
static inline void where(S *s, double r, double z, int *p, double *f) {   /* the four cells round a point, and their shares */
    double a = r / s->dr - .5 + G, b = (z + s->L / 2) / s->dz - .5 + G; int i = (int)a, k = (int)b; a -= i; b -= k; *p = i * s->m + k; f[0] = (1 - a) * (1 - b); f[1] = (1 - a) * b; f[2] = a * (1 - b); f[3] = a * b;
}
/* Straight-line move, keeping everything in the ion's own frame: turning round the axis turns the weight back. */
static inline void go(S *s, double *P, C *W, double h) {
    double x = P[0] + P[2] * h, y = P[3] * h, r = sqrt(x * x + y * y), c = r > 0 ? x / r : 1, q = r > 0 ? y / r : 0, a = P[2], b = P[3]; P[2] = a * c + b * q; P[3] = b * c - a * q; C e = c - I * q, t = e; for (int n = 1; n < s->n_; n++) t *= e; *W *= t;
    if (r > s->R) { r = 2 * s->R - r; P[2] = -P[2]; } P[0] = r; double z = P[1] + P[4] * h; if (z >= s->L / 2) z -= s->L; if (z < -s->L / 2) z += s->L; P[1] = z;
}
/* Fold the spare cells in and divide by volume. This is the exact mirror of how ions read the field: same shares, same signs, same volumes, no smoothing.
   That match is what stops the grid making energy from nothing. Smoothing one way only made a plasma with no ring grow by itself. ax, wa: signs across axis and wall, as for the matching part of E. */
static void tidy(S *s, C *f, int ax, int wa, int pa) {
    int m = s->m; double v = 2 * M_PI * s->dr * s->dz;
    for (int i = -G; i < s->nr + G; i++) for (int g = 0; g < G; g++) f[AT(i, s->nz - 1 - g)] += f[AT(i, -1 - g)], f[AT(i, g)] += f[AT(i, s->nz + g)];
    for (int k = 0; k < s->nz; k++) f[AT(0, k)] += ax * s->sg * f[AT(-1, k)], f[AT(s->nr - 1, k)] += wa * f[AT(s->nr, k)];
    for (int i = 0; i < s->nr; i++) for (int k = 0; k < s->nz; k++) f[AT(i, k)] /= s->r[i] * v;
    if (s->par) for (int i = 0; i < s->nr; i++) for (int k = 0; k < s->nz / 2; k++) { C *a = f + AT(i, k), *b = f + AT(i, s->nz - 1 - k), h = (*a + pa * *b) / 2; *a = h; *b = pa * h; }
    ghost(s, f, ax, 1); (void)m;
}
static void share(C *K, const int *o, const double *f, C w, const double *P, double Om) { C a = w * P[2], b = w * (P[3] - Om * P[0]), d = w * P[4]; for (int c = 0; c < 4; c++) { C *g = K + 4 * o[c]; g[0] += f[c] * w; g[1] += f[c] * a; g[2] += f[c] * b; g[3] += f[c] * d; } }
static void unpack(S *s, C *K, C *d, C **j, double Om) {
    for (int p = 0; p < s->n; p++) { d[p] = K[4 * p]; for (int c = 0; c < 3; c++) j[c][p] = K[4 * p + 1 + c]; }
    tidy(s, d, -1, 1, s->par); tidy(s, j[0], 1, 1, s->par); tidy(s, j[1], 1, -1, s->par); tidy(s, j[2], -1, -1, -s->par);
    if (Om != 0) { for (int i = 0; i < s->nr; i++) for (int k = 0; k < s->nz; k++) j[1][AT(i, k)] += Om * s->r[i] * d[AT(i, k)]; ghost(s, j[1], 1, -1); }
}
/* Ions: kick at the start of the step, count at the middle (for moving the field), move to the end and count again (for the next kick). */
static void group(S *s, int from, int to, double T, double Om, C *d, C **j, C *de, C **js) {
    int m = s->m, n4 = s->n * 4; double h = s->dt / 2, dt = s->dt; C *K = s->pack, *K2 = s->pack2; double *Q = s->still;
    C *e = malloc(sizeof(C) * s->n * 3); for (int p = 0; p < s->n; p++) for (int c = 0; c < 3; c++) e[3 * p + c] = s->E[c][p];
    if (Om != 0) for (int i = -G; i < s->nr + G; i++) for (int k = -G; k < s->nz + G; k++) { int p = AT(i, k); double u = Om * (i + .5) * s->dr; e[3 * p] += u * s->b[2][p]; e[3 * p + 2] -= u * s->b[0][p]; }
    memset(K, 0, n4 * sizeof(C)); memset(K2, 0, n4 * sizeof(C));
    for (int a = from; a < to; a++) { double *P = s->P + 5 * a, f[4]; C W = s->W[a]; int p; where(s, P[0], P[1], &p, f); int q[4] = {p, p + 1, p + m, p + m + 1}; double B0 = 0, B1 = 0, E0 = 0, E1 = 0; C Er = 0, Ep = 0, Ez = 0;
        for (int c = 0; c < 4; c++) { double *u = Q + 4 * q[c]; C *g = e + 3 * q[c]; B0 += f[c] * u[0]; B1 += f[c] * u[1]; E0 += f[c] * u[2]; E1 += f[c] * u[3]; Er += f[c] * g[0]; Ep += f[c] * g[1]; Ez += f[c] * g[2]; }
        double x = P[2] + h * E0, y = P[3], z = P[4] + h * E1, tr = h * B0, tz = h * B1, S2 = 2 / (1 + tr * tr + tz * tz);   /* half push, turn, half push */
        double xx = x + y * tz, yy = y + z * tr - x * tz, zz = z - y * tr; double nx = x + S2 * yy * tz, ny = y + S2 * (zz * tr - xx * tz), nz = z - S2 * yy * tr;
        W += dt / T * ((x + nx) / 2 * Er + ((y + ny) / 2 - Om * P[0]) * Ep + (z + nz) / 2 * Ez); P[2] = nx + h * E0; P[3] = ny; P[4] = nz + h * E1;
        go(s, P, &W, dt / 2); where(s, P[0], P[1], &p, f); int o[4] = {p, p + 1, p + m, p + m + 1}; share(K, o, f, s->c[a] * W, P, Om);
        go(s, P, &W, dt / 2); where(s, P[0], P[1], &p, f); int o2[4] = {p, p + 1, p + m, p + m + 1}; share(K2, o2, f, s->c[a] * W, P, Om); s->W[a] = W; }
    free(e); unpack(s, K, d, j, Om); unpack(s, K2, de, js, Om);
}
static void ions(S *s) {
    group(s, 0, s->Np, s->T, s->Om, s->d, s->j, s->de, s->js); if (s->Np == s->N) return;
    C **q = s->tmp, *mid = s->q; group(s, s->Np, s->N, s->Tb, s->Ob, mid, q, s->db, s->je);   /* mid, tmp and je are only borrowed here */
    for (int p = 0; p < s->n; p++) { s->d[p] += mid[p]; s->de[p] += s->db[p]; for (int c = 0; c < 3; c++) s->j[c][p] += q[c][p], s->js[c][p] += s->je[c][p]; }
    for (int c = 0; c < 3; c++) memcpy(s->jb[c], s->je[c], s->n * sizeof(C));
}
/* The energy books. in: power the still ring's own current feeds into the change, less friction. Everything the change gains has to come from there. */
static double power(S *s) {
    int m = s->m; double a = 0, v = 2 * M_PI * s->dr * s->dz; C **J = s->J; if (s->hyp > 0) { ghost(s, J[0], 1, 1); ghost(s, J[1], 1, -1); ghost(s, J[2], -1, -1); }
    for (int i = 0; i < s->nr; i++) for (int k = 0; k < s->nz; k++) { int p = AT(i, k); double b = 0; for (int c = 0; c < 3; c++) { C *g = J[c], d = s->eta * g[p]; if (s->hyp > 0) d -= s->hyp * (g[p + m] + g[p - m] + g[p + 1] + g[p - 1] - 4 * g[p]); b -= creal(conj(g[p] - s->je[c][p]) * s->E[c][p]) + creal(conj(g[p]) * d); } if (s->Om != 0) { double u = s->Om * s->r[i]; b += creal(conj(s->je[0][p]) * u * s->b[2][p] - conj(s->je[2][p]) * u * s->b[0][p] - conj(s->de[p]) * u * s->E[1][p]); }
        if (s->Np < s->N) { double u = (s->Ob - s->Om) * s->r[i]; b += creal(conj(s->jb[0][p]) * u * s->b[2][p] - conj(s->jb[2][p]) * u * s->b[0][p] - conj(s->db[p]) * u * s->E[1][p]); } a += b * s->r[i] * v; }
    return a;
}

/* The field that kicks the ions next. Their speeds are half a step behind, so the current is brought up to date with the push it is about to feel (Matthews' current advance method, 1994). Guessing ahead from the last two steps instead made growth from nothing. */
static void push(S *s) {
    double h = s->dt / 2; for (int c = 0; c < 3; c++) memcpy(s->je[c], s->js[c], s->n * sizeof(C));
    for (int q = 0; q < 3; q++) { efield(s, s->b, s->de, s->je, s->E, 0); if (q == 2) { double in = power(s); s->fed += (in + s->was_in) / 2 * s->dt; s->was_in = in; } warm(s); if (q == 2) break;
        for (int p = 0; p < s->n; p++) { C a = (s->je[0][p] + s->js[0][p]) / 2, f = (s->je[1][p] + s->js[1][p]) / 2, z = (s->je[2][p] + s->js[2][p]) / 2; double br = s->b0r[p], bz = s->b0z[p], n = s->n0[p], ur = ((p / s->m - G) + .5) * s->dr, u = n > 0 ? ur * (s->Om * (n - s->nb[p]) + s->Ob * s->nb[p]) / n : 0;
            s->t[0][p] = s->js[0][p] + h * (n * (s->E[0][p] + u * s->b[2][p]) + s->de[p] * s->e0r[p] + f * bz); s->t[1][p] = s->js[1][p] + h * (n * s->E[1][p] + z * br - a * bz); s->t[2][p] = s->js[2][p] + h * (n * (s->E[2][p] - u * s->b[0][p]) + s->de[p] * s->e0z[p] - f * br); }
        for (int c = 0; c < 3; c++) memcpy(s->je[c], s->t[c], s->n * sizeof(C)); }
}

API S *tip_new(int nr, int nz, double R, double L, double dt, int sub, double T, double va2, double Te, double eta, double hyp, int par, double floor_, double Om, int Np, double Tb, double Ob, const double *nb, int turns,
               const double *b0r, const double *b0z, const double *d0, const double *e0r, const double *e0z, const double *j0, int N, const double *P, const double *W, const double *c) {
    S *s = calloc(1, sizeof(S)); s->nr = nr; s->nz = nz; s->m = nz + 2 * G; s->n = (nr + 2 * G) * s->m; s->R = R; s->L = L; s->dr = R / nr; s->dz = L / nz; s->dt = dt; s->sub = sub; s->T = T; s->va2 = va2; s->Te = Te; s->eta = eta; s->hyp = hyp; s->Om = Om; s->n_ = turns; s->in = I * turns; s->sg = turns % 2 ? 1 : -1; s->Np = Np; s->Tb = Tb; s->Ob = Ob; s->par = par; s->N = N;
    double **D[6] = {&s->b0r, &s->b0z, &s->d0, &s->e0r, &s->e0z, &s->j0}; const double *F[6] = {b0r, b0z, d0, e0r, e0z, j0}; static const int ax[6] = {-1, 1, 1, -1, 1, -1}, wa[6] = {-1, 1, 1, 1, 1, 1};
    for (int f = 0; f < 6; f++) { *D[f] = dz_(s); for (int i = 0; i < nr; i++) memcpy(*D[f] + AT(i, 0), F[f] + i * nz, nz * sizeof(double)); ghostd(s, *D[f], ax[f], wa[f]); }
    s->nb = dz_(s); if (nb) { for (int i = 0; i < nr; i++) memcpy(s->nb + AT(i, 0), nb + i * nz, nz * sizeof(double)); ghostd(s, s->nb, 1, 1); }
    s->n0 = dz_(s); memcpy(s->n0, s->d0, s->n * sizeof(double)); for (int p = 0; p < s->n; p++) if (s->d0[p] < floor_) s->d0[p] = floor_;
    s->r = malloc(nr * sizeof(double)); for (int i = 0; i < nr; i++) s->r[i] = (i + .5) * s->dr;
    s->still = calloc(s->n, 4 * sizeof(double)); for (int p = 0; p < s->n; p++) s->still[4 * p] = s->b0r[p], s->still[4 * p + 1] = s->b0z[p], s->still[4 * p + 2] = s->e0r[p], s->still[4 * p + 3] = s->e0z[p];
    C **V[] = {s->b, s->E, s->J, s->j, s->js, s->je, s->t, s->k, s->sum, s->was, s->jb, s->tmp}; for (int v = 0; v < 12; v++) for (int c_ = 0; c_ < 3; c_++) V[v][c_] = cz(s);
    s->d = cz(s); s->de = cz(s); s->db = cz(s); s->q = cz(s); s->sq = cz(s); s->pack = calloc(s->n, 4 * sizeof(C)); s->pack2 = calloc(s->n, 4 * sizeof(C)); s->P = malloc(5 * sizeof(double) * (N + 1)); memcpy(s->P, P, 5 * sizeof(double) * N); s->W = malloc(sizeof(C) * (N + 1)); memcpy(s->W, W, sizeof(C) * N); s->c = malloc(sizeof(double) * (N + 1)); memcpy(s->c, c, sizeof(double) * N); return s;
}
API void tip_free(S *s) {
    free(s->b0r); free(s->b0z); free(s->d0); free(s->e0r); free(s->e0z); free(s->j0); free(s->r); free(s->still); C **V[] = {s->b, s->E, s->J, s->j, s->js, s->je, s->t, s->k, s->sum, s->was, s->jb, s->tmp}; for (int v = 0; v < 12; v++) for (int c = 0; c < 3; c++) free(V[v][c]);
    free(s->d); free(s->db); free(s->nb); free(s->n0); free(s->pack2); free(s->de); free(s->q); free(s->sq); free(s->pack); free(s->P); free(s->W); free(s->c); free(s);
}
/* mode 0: the real thing. 1: ions do not answer (only the field moves). 2: E is held as given (for checking the ions). */
API void tip_run(S *s, int steps, int mode) {
    for (int q = 0; q < steps; q++) {
        if (mode != 1) ions(s);
        s->step++; if (mode == 2) continue;
        fields(s); if (mode != 1) { squeeze(s); push(s); }
    }
}
/* Copy a field out or in. what: 0 b, 1 E, 2 ion current, 3 density. */
API void tip_get(S *s, int what, int c, C *o) { C *f = what == 0 ? s->b[c] : what == 1 ? s->E[c] : what == 2 ? s->j[c] : s->d; for (int i = 0; i < s->nr; i++) memcpy(o + i * s->nz, f + AT(i, 0), s->nz * sizeof(C)); }
API void tip_set(S *s, int what, int c, const C *o) { C *f = what == 0 ? s->b[c] : s->E[c]; for (int i = 0; i < s->nr; i++) memcpy(f + AT(i, 0), o + i * s->nz, s->nz * sizeof(C)); if (what == 1) ghost(s, f, c == 2 ? -1 : 1, c == 0 ? 1 : -1); }
/* out: energy in the field, energy in the ions (with what squeezed warm electrons store), energy fed in so far */
API void tip_books(S *s, double *o) {
    double a = 0, b = 0, v = 2 * M_PI * s->dr * s->dz; for (int i = 0; i < s->nr; i++) for (int k = 0; k < s->nz; k++) for (int c = 0; c < 3; c++) { C q = s->b[c][AT(i, k)]; a += (creal(q) * creal(q) + cimag(q) * cimag(q)) * s->r[i] * v; }
    if (s->Te > 0) for (int i = 0; i < s->nr; i++) for (int k = 0; k < s->nz; k++) { int p = AT(i, k); b += s->Te / s->T * (creal(s->sq[p]) * creal(s->sq[p]) + cimag(s->sq[p]) * cimag(s->sq[p])) / s->d0[p] * s->r[i] * v; }
    for (int i = 0; i < s->N; i++) b += (i < s->Np ? 1 : s->Tb / s->T) * s->c[i] * (creal(s->W[i]) * creal(s->W[i]) + cimag(s->W[i]) * cimag(s->W[i])); o[0] = a * s->va2 / 2; o[1] = b * s->T / 2; o[2] = s->fed;
}
API void tip_ions(S *s, double *P, double *W) { memcpy(P, s->P, 5 * sizeof(double) * s->N); memcpy(W, s->W, sizeof(C) * s->N); }   /* where the ions are now, and how much each has changed */
API double tip_weight(S *s) { double a = 0; for (int i = 0; i < s->N; i++) a += s->c[i] * (creal(s->W[i]) * creal(s->W[i]) + cimag(s->W[i]) * cimag(s->W[i])); return a; }
