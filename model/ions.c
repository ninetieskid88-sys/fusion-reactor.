// The real model. One file, used unchanged by the big test runs (compiled for the computer, see experiment/real.py) and by
// the control room (compiled to WebAssembly, see model/build.sh). It follows single ions. No libraries: even the maths
// functions are here, so every computer does the same sums.
//
// Units, collision tests: ion mass, temperature, thermal speed and gyrofrequency are 1, so the gyroradius is 1 and the
// collision time tau (Braginskii's) equals x. Units, reactor: length = plasma radius, time = 1 / gyrofrequency at B0, axis x.
// NOT here: turbulence, electrons, electric fields, the ions' effect on the field, fusion.
#include <stdint.h>
#define L 16 // everything runs 16 at a time
#define PI 3.14159265358979323846
#ifdef __wasm__
#define API(n) __attribute__((export_name(#n)))
#define LOCAL static
#else
#define API(n) __attribute__((visibility("default")))
#define LOCAL static _Thread_local
#endif
#define EACH _Pragma("clang loop vectorize(enable)") for (int l = 0; l < L; l++)
typedef float vf[L];
static inline float rootf(float x) { return __builtin_sqrtf(x); }
static inline float bitsf(int32_t i) { union { int32_t i; float f; } u = {i}; return u.f; }
static inline int32_t fbits(float f) { union { float f; int32_t i; } u = {f}; return u.i; }
static inline float expo(float x) { // Cephes, good to about 1 part in 10^7. x from -87 to 88
  x = x < -87.f ? -87.f : x; float n = (float)(int)(x * 1.44269504f + (x < 0 ? -.5f : .5f)); x -= n * .693359375f; x += n * 2.12194440e-4f;
  float y = ((((1.9875691500e-4f * x + 1.3981999507e-3f) * x + 8.3334519073e-3f) * x + 4.1665795894e-2f) * x + 1.6666665459e-1f) * x + 5.0000001201e-1f;
  return (y * x * x + x + 1.f) * bitsf(((int)n + 127) << 23);
}
static inline float loga(float x) { // natural log, Cephes
  int32_t i = fbits(x), e = (i >> 23) - 126; float m = bitsf((i & 0x7fffff) | 0x3f000000); int lo = m < .707106781f; float n = (float)(e - lo); m = lo ? m + m - 1.f : m - 1.f; float z = m * m;
  float y = ((((((((7.0376836292e-2f * m - 1.1514610310e-1f) * m + 1.1676998740e-1f) * m - 1.2420140846e-1f) * m + 1.4249322787e-1f) * m - 1.6668057665e-1f) * m + 2.0000714765e-1f) * m - 2.4999993993e-1f) * m + 3.3333331174e-1f) * m * z;
  return m + (y - 2.12194440e-4f * n - .5f * z) + .693359375f * n;
}
static inline void turn1(float u, float *c, float *s) { // cos and sin of u whole turns, u from 0 to 1
  float q = (float)(int)(u * 4.f + .5f), a = (u - q * .25f) * 6.283185307f, z = a * a; int k = (int)q & 3;
  float S = ((-1.9515295891e-4f * z + 8.3321608736e-3f) * z - 1.6666654611e-1f) * z * a + a, C = ((2.443315711809948e-5f * z - 1.388731625493765e-3f) * z + 4.166664568298827e-2f) * z * z - .5f * z + 1.f;
  float x = k & 1 ? S : C, y = k & 1 ? C : S; *c = (k == 1 || k == 2) ? -x : x; *s = k > 1 ? -y : y;
}
// random numbers: xoshiro128+ in 16 separate lanes, started by splitmix64
LOCAL uint32_t s0[L], s1[L], s2[L], s3[L]; LOCAL uint64_t mixer;
static inline uint32_t next(void) { uint64_t z = (mixer += 0x9e3779b97f4a7c15ull); z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ull; z = (z ^ (z >> 27)) * 0x94d049bb133111ebull; return (uint32_t)((z ^ (z >> 31)) >> 32); }
API(seed) void seed(uint32_t s) { mixer = s * 0x5851f42d4c957f2dull; for (int i = 0; i < L; i++) { s0[i] = next(); s1[i] = next(); s2[i] = next(); s3[i] = next() | 1; } }
static inline void rnd(float *restrict o) { EACH { uint32_t r = s0[l] + s3[l], t = s1[l] << 9; s2[l] ^= s0[l]; s3[l] ^= s1[l]; s1[l] ^= s2[l]; s0[l] ^= s3[l]; s2[l] ^= t; s3[l] = (s3[l] << 11) | (s3[l] >> 21); o[l] = ((float)(int32_t)(r >> 9) + .5f) * 1.1920929e-7f; } }
static inline void normal(float *restrict o) { vf a, b; rnd(a); rnd(b); EACH { float c, s; turn1(b[l], &c, &s); o[l] = rootf(-2.f * loga(a[l])) * c; } }

typedef struct { vf x, y, z; } V3;
// tag: physics. Coulomb collisions between 16 pairs of like ions for time h (in collision times). Many tiny deflections
// make the relative velocity u wander over a sphere, so its mean cosine is exp(-2 s), s = 6 sqrt(pi) h / u^3 (Takizuka and
// Abe's spread, in Braginskii's tau). The cosine is drawn from exp(A cos) with that exact mean (Nanbu 1997; A by Kroger's fit).
static inline void collide(V3 *restrict a, V3 *restrict b, float h) {
  vf r1, r2; rnd(r1); rnd(r2); const float K = 12.f * 1.7724538509f * h;
  EACH {
    float ux = a->x[l] - b->x[l], uy = a->y[l] - b->y[l], uz = a->z[l] - b->z[l], pp = ux * ux + uy * uy + 1e-20f, up = rootf(pp), um = rootf(pp + uz * uz);
    float s = K / (um * um * um); s = s > 20.f ? 20.f : s;
    float y = expo(-s), gap = s < .01f ? s * (1.f - s * (.5f - s * .16666667f)) : 1.f - y, y2 = y * y, A = y * (3.f - (6.f * y2 + y2 * y2 - 2.f * y2 * y2 * y2) * .2f) / (gap * (1.f + y));
    float w = A > 40.f ? 0.f : expo(-2.f * A), om = -loga(r1[l] + (1.f - r1[l]) * w) / A; om = om < 0.f ? 0.f : om > 2.f ? 2.f : om; // 1 - cos
    float c, d, sn = rootf(om * (2.f - om)); turn1(r2[l], &c, &d); c *= sn; d *= sn;
    float ix = ux / up, iy = uy / up, dx = .5f * (ix * uz * c - iy * um * d - ux * om), dy = .5f * (iy * uz * c + ix * um * d - uy * om), dz = .5f * (-up * c - uz * om);
    a->x[l] += dx; a->y[l] += dy; a->z[l] += dz; b->x[l] -= dx; b->y[l] -= dy; b->z[l] -= dz;
  }
}

// tag: physics-method. Method 1: how far does heat wander? Each group of N ions is a small plasma of its own. Turning in the
// field moves no guiding centre, so the wander is the sum of the jumps in heat flux J = sum (v^2/2 - 5/2) v that collisions
// cause. Adds up wander^2 / (4 * time * N) and its square over 16 * batches fresh groups, each watched for `steps` steps of
// h collision times. Compare with experiment/exact.py. out: sum, sum of squares, groups.
#define NMAX 1024
LOCAL V3 ion[NMAX]; LOCAL int order[NMAX];
API(wander) int wander(double x, double h, int N, int steps, int batches, int on, double *out) {
  if (N < 2 || N > NMAX || N & 1) return 1;
  float cc = (float)__builtin_cos(0), ss = 0; { double a = x * h, t = 1, c = 0, s = 0; for (int i = 0; i < 24; i++) { (i & 1 ? (s += (i & 2 ? -t : t)) : (c += (i & 2 ? -t : t))); t *= a / (i + 1); } cc = (float)c; ss = (float)s; }
  for (int i = 0; i < N; i++) order[i] = i;
  for (int b = 0; b < batches; b++) {
    for (int i = 0; i < N; i++) { normal(ion[i].x); normal(ion[i].y); normal(ion[i].z); }
    vf gx = {0}, gy = {0};
    for (int t = 0; t < steps; t++) {
      if (on) for (int i = N - 1; i > 0; i--) { int j = (int)(((uint64_t)next() * (uint32_t)(i + 1)) >> 32), q = order[i]; order[i] = order[j]; order[j] = q; }
      for (int q = 0; q < N; q += 2) {
        V3 *restrict a = &ion[order[q]], *restrict c = &ion[order[q + 1]]; vf ox, oy;
        EACH {
          float vx = cc * a->x[l] + ss * a->y[l], vy = cc * a->y[l] - ss * a->x[l], wx = cc * c->x[l] + ss * c->y[l], wy = cc * c->y[l] - ss * c->x[l];
          a->x[l] = vx; a->y[l] = vy; c->x[l] = wx; c->y[l] = wy; float e = .5f * (vx * vx + vy * vy + a->z[l] * a->z[l]) - 2.5f, f = .5f * (wx * wx + wy * wy + c->z[l] * c->z[l]) - 2.5f; ox[l] = e * vx + f * wx; oy[l] = e * vy + f * wy;
        }
        if (on) collide(a, c, (float)h);
        EACH { float vx = a->x[l], vy = a->y[l], vz = a->z[l], wx = c->x[l], wy = c->y[l], wz = c->z[l], e = .5f * (vx * vx + vy * vy + vz * vz) - 2.5f, f = .5f * (wx * wx + wy * wy + wz * wz) - 2.5f; gx[l] += e * vx + f * wx - ox[l]; gy[l] += e * vy + f * wy - oy[l]; }
      }
    }
    double n = 4 * steps * h * x * N; for (int l = 0; l < L; l++) { double g = ((double)gx[l] * gx[l] + (double)gy[l] * gy[l]) / n; out[0] += g; out[1] += g * g; out[2] += 1; }
  }
  return 0;
}

// tag: physics (paths) in imposed waves. How fast do random electric waves spread ions across a steady field? The whole
// circling path is followed, with nothing averaged away. Every ion gets its own random set of N waves.
// The potential is a sum of waves cos(k.x - w t + phase). Units: gyrofrequency 1, wavenumber k0 = 1 (so the size of an eddy is 1).
//   speed   thermal speed, which equals the gyroradius. one = 1 gives every ion exactly this circling speed instead of a spread
//   drift   rms E x B drift in one direction, sigma = rms wave frequency, so Kubo number = drift / sigma
//   broad   1: kx and ky spread as a bell curve of width k0 (eddies of many sizes). 0: every wave has |k| = k0
// The spread <R^2> / 4 of the guiding centres is added to out[0..MARKS) at MARKS even times, and again weighted by how much
// heat each ion carries in out[MARKS..2 MARKS). Then: ions, sum and sum of squares of the late slope, the same weighted,
// and the rms change in total energy over T (only meaningful for waves that do not change, sigma = 0).
#define MARKS 10
#define WAVES 256
API(waves) int waves(double speed, int one, double drift, double sigma, int broad, int N, double dt, int steps, int batches, double *out) {
  static const float T2 = 6.283185307f, R2 = .1591549431f; LOCAL vf kx[WAVES], ky[WAVES], p[WAVES], w[WAVES];
  if (N > WAVES || steps % MARKS) return 1; int every = steps / MARKS;
  double C = 0, S = 0, t = 1; for (int i = 0; i < 24; i++) { if (i & 1) S += i & 2 ? -t : t; else C += i & 2 ? -t : t; t *= dt / (i + 1); } const float c = (float)C, s = (float)S, h = (float)dt, half = h / 2;
  float a = (float)(drift * __builtin_sqrt(2.0 / N) * (broad ? 1 : __builtin_sqrt(2.0))); // potential of one wave; drift in one direction has variance N a^2 <k_y^2> / 2
  for (int b = 0; b < batches; b++) {
    vf vx, vy, x = {0}, y = {0}, g0x, g0y, wt, ex, ey, m5, wm5, H0 = {0};
    normal(vx); normal(vy); if (one) { vf u; rnd(u); EACH { float q, r; turn1(u[l], &q, &r); vx[l] = q; vy[l] = r; } }
    EACH { vx[l] *= (float)speed; vy[l] *= (float)speed; float e = one ? 1 : (vx[l] * vx[l] + vy[l] * vy[l]) / (float)(2 * speed * speed + 1e-30) - 1; wt[l] = speed > 0 && !one ? (e * e + .5f) / 1.5f : 1; g0x[l] = vy[l]; g0y[l] = -vx[l]; }
    for (int n = 0; n < N; n++) { normal(kx[n]); normal(ky[n]); if (!broad) { vf u; rnd(u); EACH { float q, r; turn1(u[l], &q, &r); kx[n][l] = q; ky[n][l] = r; } } rnd(p[n]); normal(w[n]); EACH { kx[n][l] *= R2; ky[n][l] *= R2; w[n][l] *= (float)(sigma * dt) * R2; } }
    #define FIELD(H) EACH { ex[l] = 0; ey[l] = 0; } for (int n = 0; n < N; n++) EACH { float q = p[n][l] + kx[n][l] * x[l] + ky[n][l] * y[l], C1, S1; q -= __builtin_floorf(q); turn1(q, &C1, &S1); ex[l] += kx[n][l] * S1; ey[l] += ky[n][l] * S1; H; } EACH { ex[l] *= a * T2; ey[l] *= a * T2; }
    FIELD(H0[l] += a * C1)
    EACH H0[l] += .5f * (vx[l] * vx[l] + vy[l] * vy[l]);
    for (int j = 0; j < steps; j++) { // half a push, an exact circle, half a push
      EACH { float A = vx[l] + half * ex[l], B = vy[l] + half * ey[l], D = c * A + s * B, F1 = c * B - s * A; x[l] += B - F1; y[l] += D - A; vx[l] = D; vy[l] = F1; }
      for (int n = 0; n < N; n++) EACH { float q = p[n][l] - w[n][l]; p[n][l] = q - __builtin_floorf(q); }
      FIELD()
      EACH { vx[l] += half * ex[l]; vy[l] += half * ey[l]; }
      if ((j + 1) % every == 0) { int m = (j + 1) / every - 1; for (int l = 0; l < L; l++) { float X = x[l] + vy[l] - g0x[l], Y = y[l] - vx[l] - g0y[l], r = (X * X + Y * Y) / 4; out[m] += r; out[MARKS + m] += r * wt[l]; if (m == MARKS / 2 - 1) { m5[l] = r; wm5[l] = r * wt[l]; } if (m == MARKS - 1) { double d = (r - m5[l]) / (dt * steps / 2), e = (r * wt[l] - wm5[l]) / (dt * steps / 2); double *o = out + 2 * MARKS; o[0] += 1; o[1] += d; o[2] += d * d; o[3] += e; o[4] += e * e; } } }
    }
    vf H = {0}; FIELD(H[l] += a * C1) for (int l = 0; l < L; l++) { double d = H[l] + .5 * (vx[l] * vx[l] + vy[l] * vy[l]) - H0[l]; out[2 * MARKS + 5] += d * d; }
  }
  return 0;
}

// tag: physics (paths) in a simplified field: a stretched Hill's vortex, an analytic field-reversed plasma. Boris pusher,
// leapfrog, no collisions. An ion that crosses the edge stops and counts as lost. Double precision.
#ifdef __wasm__
#define FMAX 65536
#else
#define FMAX 262144
#endif
#define COLS 8
static double F[COLS][FMAX]; static int nf; static double kk; // x y z vx vy vz, then energy and angular momentum
API(column) double *column(int i) { return F[i]; }
static inline double fluxat(double x, double y, double z) { double r = y * y + z * z; return .5 * r * (1 - r - x * x / (kk * kk)); }
API(load) int load(int n, double k, double vth) { // density follows the magnetic flux, one temperature
  if (n > FMAX || n < 1) return 1; nf = n; kk = k; vf a, b, c, d;
  for (int got = 0; got < n;) { rnd(a); rnd(b); rnd(c); rnd(d); for (int l = 0; l < L && got < n; l++) { double x = (2 * a[l] - 1) * k, y = 2 * b[l] - 1, z = 2 * c[l] - 1; if (d[l] * .125 < fluxat(x, y, z)) { F[0][got] = x; F[1][got] = y; F[2][got] = z; got++; } } }
  for (int i = 0; i < n; i += L) { normal(a); normal(b); normal(c); for (int l = 0; l < L && i + l < n; l++) { F[3][i + l] = a[l] * vth; F[4][i + l] = b[l] * vth; F[5][i + l] = c[l] * vth; } }
  return 0;
}
static inline int push(int i, double dt, int uniform, double *restrict m) {
  double x = F[0][i], y = F[1][i], z = F[2][i], q = 1 / (kk * kk), h = dt / 2, r = y * y + z * z, u = x * x * q;
  double tx = uniform ? h : (1 - 2 * r - u) * h, ty = uniform ? 0 : x * y * q * h, tz = uniform ? 0 : x * z * q * h, s = 2 / (1 + tx * tx + ty * ty + tz * tz), vx = F[3][i], vy = F[4][i], vz = F[5][i];
  double ax = vx + vy * tz - vz * ty, ay = vy + vz * tx - vx * tz, az = vz + vx * ty - vy * tx; m[0] = vx + (ay * tz - az * ty) * s; m[1] = vy + (az * tx - ax * tz) * s; m[2] = vz + (ax * ty - ay * tx) * s;
  return uniform || fluxat(x + m[0] * dt, y + m[1] * dt, z + m[2] * dt) > 0;
}
/** Follow ions a to b for some steps. Returns how many are still inside. An ion is marked lost by a stopped (zero) speed. */
API(follow) int follow(int a, int b, int steps, double dt, int uniform) {
  int in = 0;
  for (int i = a; i < b; i++) {
    double m[3]; int ok = F[3][i] != 0 || F[4][i] != 0 || F[5][i] != 0;
    for (int t = 0; t < steps && ok; t++) { ok = push(i, dt, uniform, m); F[0][i] += m[0] * dt; F[1][i] += m[1] * dt; F[2][i] += m[2] * dt; F[3][i] = m[0]; F[4][i] = m[1]; F[5][i] = m[2]; }
    if (!ok) F[3][i] = F[4][i] = F[5][i] = 0; else in++;
  }
  return in;
}
/** Energy and canonical angular momentum of every ion now, for the accuracy tests. */
API(measure) void measure(double dt) { for (int i = 0; i < nf; i++) { double m[3]; push(i, dt, 0, m); double vy = (F[4][i] + m[1]) / 2, vz = (F[5][i] + m[2]) / 2; F[6][i] = F[3][i] * F[3][i] + F[4][i] * F[4][i] + F[5][i] * F[5][i]; F[7][i] = F[1][i] * vz - F[2][i] * vy + fluxat(F[0][i], F[1][i], F[2][i]); } }

#ifndef __wasm__
// tag: physics-method. Method 2: ions really move, and collide only with near neighbours. A hot stripe T = 1 + amp cos(kX)
// across a slab fades as heat crosses the field, as exp(-2/3 chi k^2 t). Height of the stripe goes in out[0..blocks].
#include <stdlib.h>
#include <math.h>
API(stripe) int stripe(double x, double h, int n, int size, int steps, int every, double length, double amp, double *out) {
  int row = size * L; if (n % row || size > NMAX) return 1;
  float *P[2], *Q[2][3], dt = (float)(h * x), len = (float)length, k = (float)(2 * PI / length), c = cosf(dt), s = sinf(dt); int *head = malloc(sizeof(int) * (n + 1)), *bin = malloc(sizeof(int) * n);
  for (int j = 0; j < 2; j++) { P[j] = aligned_alloc(64, 4 * (size_t)n); for (int d = 0; d < 3; d++) Q[j][d] = aligned_alloc(64, 4 * (size_t)n); }
  // an ion sits at [row][slot][lane]: lanes are 16 neighbouring groups, slots are the members of one group
  for (int i = 0; i < n; i += L) { vf u, a, b, z; rnd(u); normal(a); normal(b); normal(z); for (int l = 0; l < L; l++) { float X = (i + l + u[l]) * len / n, t = sqrtf(1 + (float)amp * cosf(k * X)); P[0][i + l] = X - b[l] * t; Q[0][0][i + l] = a[l] * t; Q[0][1][i + l] = b[l] * t; Q[0][2][i + l] = z[l] * t; } }
  for (int t = 0; t <= steps; t++) {
    float *p = P[0], *vx = Q[0][0], *vy = Q[0][1], *vz = Q[0][2];
    if (t % every == 0) { double H = 0; for (int i = 0; i < n; i++) H += (vx[i] * vx[i] + vy[i] * vy[i] + vz[i] * vz[i]) / 3 * cosf(k * (p[i] + vy[i])); out[t / every] = 2 * H / n; }
    if (t == steps) break;
    // the turn and the drift between collisions, both exact
    #pragma clang loop vectorize(enable)
    for (int i = 0; i < n; i++) { float a = vx[i], b = vy[i], A = c * a + s * b, B = c * b - s * a; p[i] += b - B; vx[i] = A; vy[i] = B; }
    if (t % 5 == 0) { // sort along the slab by counting: one bin per ion on average
      for (int i = 0; i <= n; i++) head[i] = 0;
      for (int i = 0; i < n; i++) { float q = p[i] - len * floorf(p[i] / len); if (q >= len) q = 0; p[i] = q; int b = (int)(q * (n / len)); if (b >= n) b = n - 1; bin[i] = b; head[b + 1]++; }
      for (int i = 0; i < n; i++) head[i + 1] += head[i];
      for (int i = 0; i < n; i++) { int r = head[bin[i]]++, g = r / size, to = (g / L) * row + (r % size) * L + g % L; P[1][to] = p[i]; Q[1][0][to] = vx[i]; Q[1][1][to] = vy[i]; Q[1][2][to] = vz[i]; }
      float *w = P[0]; P[0] = P[1]; P[1] = w; for (int d = 0; d < 3; d++) { w = Q[0][d]; Q[0][d] = Q[1][d]; Q[1][d] = w; } vx = Q[0][0]; vy = Q[0][1]; vz = Q[0][2];
    }
    for (int r = 0; r < n; r += row) {
      for (int i = 0; i < size; i++) order[i] = i; for (int i = size - 1; i > 0; i--) { int j = (int)(((uint64_t)next() * (uint32_t)(i + 1)) >> 32), q = order[i]; order[i] = order[j]; order[j] = q; }
      for (int q = 0; q < size; q += 2) { int i = r + order[q] * L, j = r + order[q + 1] * L; V3 a, b; EACH { a.x[l] = vx[i + l]; a.y[l] = vy[i + l]; a.z[l] = vz[i + l]; b.x[l] = vx[j + l]; b.y[l] = vy[j + l]; b.z[l] = vz[j + l]; } collide(&a, &b, (float)h); EACH { vx[i + l] = a.x[l]; vy[i + l] = a.y[l]; vz[i + l] = a.z[l]; vx[j + l] = b.x[l]; vy[j + l] = b.y[l]; vz[j + l] = b.z[l]; } }
    }
  }
  for (int j = 0; j < 2; j++) { free(P[j]); for (int d = 0; d < 3; d++) free(Q[j][d]); } free(head); free(bin); return 0;
}
#endif
