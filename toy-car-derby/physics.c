/* Toy car derby: physics of five soft cars in one arena.
 * The lattice is the one from the test lab. The solver is different: it moves the nodes directly (XPBD),
 * so 480 steps in a second are sufficient. Units: metre, kilogram, second. +x front, +y up, +z right. */
typedef float f; typedef unsigned short u16; typedef unsigned char u8;
#define BIG __attribute__((noinline)) /* a very large function is slow as JavaScript, because the browser does not optimise it */
#define EX __attribute__((visibility("default")))
#define NC 5
#define MN 400
#define MB 2600
#define MJ 900
#define MF 330
#define MQ 100
#define MS 24
#define MK 9000
__attribute__((no_builtin("memset"))) void *memset(void *d, int c, unsigned long n) { u8 *p = d; while (n--) *p++ = c; return d; }
__attribute__((no_builtin("memcpy"))) void *memcpy(void *d, const void *s, unsigned long n) { u8 *p = d; const u8 *q = s; while (n--) *p++ = *q++; return d; }
#define sq(a) __builtin_sqrtf(a)
#define ab(a) __builtin_fabsf(a)
static inline f mn(f a, f b) { return a < b ? a : b; }
static inline f mx(f a, f b) { return a > b ? a : b; }
static inline f cl(f v, f a, f b) { return v < a ? a : v > b ? b : v; }

/* car template, the same for all cars */
int cnt[8]; /* 0 nodes, 1 beams, 2 joints, 3 faces, 4 cells, 5 first hub node */
f W[MN], M[MN], Rd[MN], RX[MN][4]; u8 Pt[MN];
u16 Ba[MB], Bb[MB]; f B0[MB], By[MB], Bc[MB];
u16 Ja[MJ], Jb[MJ]; f J0[MJ], Js[MJ], Jc[MJ];
u16 Fn[MF][4]; f Fs[MF]; u16 Qn[MQ][8]; f Qv[MQ];
/* state of each car */
f X[NC][MN][4], V[NC][MN][4], O[NC][MN][4]; /* X[3] = damage of the node, 0 to 1 */
f BL[NC][MB], JH[NC][MJ]; u8 On[NC][16]; u8 Frz[NC][16]; f Loose[NC][16];
/* car data for JS: 0-2 mass centre, 3-5 speed, 6-8 X axis, 9-11 Y axis, 12-14 Z axis, 15-17 turn rate, 18 wheels on the ground, 19 plastic front, 20 plastic rear, 21 awake, 22 forward speed, 23 upside down time, 24 side speed, 25 alive (powered), 26 in the air time */
f C[NC][32];
/* input: 0 gas (-1..1), 1 steer, 2 hand brake, 3 power, 4 top speed, 5 grip, 6 brake */
f In[NC][8];
/* contact report: car against car, or against 5 wall, 6 ground, 7+ shape. 0 impulse, 1-3 point, 4 speed */
f Hit[NC][8 + MS][5];
/* shapes: 0 type (0 off, 1 ball, 2 bar, 3 box, 4 ramp, 5 free ball, 6 barrel), 1-3 position, 4-6 speed, 7 radius, 8-10 half size, 11-12 cos and sin of the yaw, 13 turn rate, 14 mass, 15 touched */
f S[MS][16];
f Par[32]; /* 0 pit open (0/1), 1 pit radius, 2 yield, 3 hardening, 4 joint strength, 5 arena half x, 6 half z, 7 corner radius, 8 gravity, 9 elastic softness */
f Bub[NC][4];
static u16 Kn[MK], Kf[MK]; static u8 Ka[MK], Kb[MK]; static int nK;
static f Fc[NC][MF][3];

static f sn(f a) { a *= 0.15915494f; a -= __builtin_floorf(a + 0.5f); f y = a * (8.0f - 16.0f * ab(a)); return y * (0.775f + 0.225f * ab(y)); }
/* distance to the wall, positive inside, and the direction to the inside */
static f wall(f x, f z, f *nx, f *nz) {
  f r = Par[7], ax = ab(x) - (Par[5] - r), az = ab(z) - (Par[6] - r), sx = x < 0 ? -1 : 1, sz = z < 0 ? -1 : 1;
  if (ax > 0 && az > 0) { f l = sq(ax * ax + az * az) + 1e-9f; *nx = -sx * ax / l; *nz = -sz * az / l; return r - l; }
  if (ax > az) { *nx = -sx; *nz = 0; return r - ax; } *nx = 0; *nz = -sz; return r - az;
}
EX f height(f x, f z) {
  f nx, nz, d = wall(x, z, &nx, &nz), r = sq(x * x + z * z), k = cl((r - 4.5f) / 4, 0, 1), y = k * (0.055f * sn(0.31f * x + 1.3f) * sn(0.27f * z) + 0.035f * sn(0.83f * x + 0.6f * z));
  if (d < 7) { f q = (7 - d) / 7; y += 1.25f * q * q; } return y;
}
EX f *ptr(int i) { void *p[] = { cnt, W, M, Rd, RX, Pt, Ba, Bb, B0, By, Bc, Ja, Jb, J0, Js, Jc, Fn, Fs, Qn, Qv, X, V, BL, JH, On, Frz, C, In, Hit, S, Par, O }; return p[i]; }

/* Rigid motion of a car: axes from the chassis, speed and turn rate from all the attached nodes. */
BIG static void frame(int c) {
  f (*x)[4] = X[c], (*v)[4] = V[c], *q = C[c]; int n = cnt[0]; f o[3] = {0}, u[3] = {0}, T = 0, F[3] = {0}, R[3] = {0}, S0[3] = {0}, S1[3] = {0};
  for (int i = 0; i < n; i++) { if (!On[c][Pt[i]]) continue; f m = M[i]; T += m; for (int k = 0; k < 3; k++) { o[k] += m * x[i][k]; u[k] += m * v[i][k]; } if (Pt[i] == 0) for (int k = 0; k < 3; k++) { if (RX[i][0] > 0) F[k] += x[i][k]; else R[k] += x[i][k]; if (RX[i][2] > 0.1f) S1[k] += x[i][k]; else if (RX[i][2] < -0.1f) S0[k] += x[i][k]; } }
  static f nf, nr, ns0, ns1; if (!nf) for (int i = 0; i < n; i++) if (Pt[i] == 0) { if (RX[i][0] > 0) nf++; else nr++; if (RX[i][2] > 0.1f) ns1++; else if (RX[i][2] < -0.1f) ns0++; }
  f a[3], b[3], y[3], l; for (int k = 0; k < 3; k++) { o[k] /= T; u[k] /= T; q[k] = o[k]; q[3 + k] = u[k]; a[k] = F[k] / nf - R[k] / nr; b[k] = S1[k] / ns1 - S0[k] / ns0; }
  l = 1 / (sq(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) + 1e-9f); for (int k = 0; k < 3; k++) a[k] *= l;
  y[0] = b[1] * a[2] - b[2] * a[1]; y[1] = b[2] * a[0] - b[0] * a[2]; y[2] = b[0] * a[1] - b[1] * a[0]; l = 1 / (sq(y[0] * y[0] + y[1] * y[1] + y[2] * y[2]) + 1e-9f); for (int k = 0; k < 3; k++) y[k] *= l;
  b[0] = a[1] * y[2] - a[2] * y[1]; b[1] = a[2] * y[0] - a[0] * y[2]; b[2] = a[0] * y[1] - a[1] * y[0];
  for (int k = 0; k < 3; k++) { q[6 + k] = a[k]; q[9 + k] = y[k]; q[12 + k] = b[k]; }
  f w[3] = {0}, I[3] = {1e-3f, 1e-3f, 1e-3f}; f *A[3] = {q + 6, q + 9, q + 12};
  for (int i = 0; i < n; i++) { if (!On[c][Pt[i]]) continue; f r[3], s[3]; for (int k = 0; k < 3; k++) { r[k] = x[i][k] - o[k]; s[k] = v[i][k] - u[k]; } f h[3] = { r[1] * s[2] - r[2] * s[1], r[2] * s[0] - r[0] * s[2], r[0] * s[1] - r[1] * s[0] }, r2 = r[0] * r[0] + r[1] * r[1] + r[2] * r[2];
    for (int k = 0; k < 3; k++) { f d = r[0] * A[k][0] + r[1] * A[k][1] + r[2] * A[k][2]; w[k] += M[i] * (h[0] * A[k][0] + h[1] * A[k][1] + h[2] * A[k][2]); I[k] += M[i] * (r2 - d * d); } }
  for (int k = 0; k < 3; k++) w[k] /= I[k]; for (int k = 0; k < 3; k++) q[15 + k] = w[0] * A[0][k] + w[1] * A[1][k] + w[2] * A[2][k];
}

/* The motor and the tyres act on the full car. They move it, but they do not bend it. */
static void drive(int c, f h, f *a, f *al) {
  f *q = C[c], *in = In[c]; f *Ax = q + 6, *Ay = q + 9, *Az = q + 12, vF = 0, vL = 0, wy = 0, wx = 0, wz = 0;
  for (int k = 0; k < 3; k++) { vF += q[3 + k] * Ax[k]; vL += q[3 + k] * Az[k]; wx += q[15 + k] * Ax[k]; wy += q[15 + k] * Ay[k]; wz += q[15 + k] * Az[k]; a[k] = al[k] = 0; }
  q[22] = vF; q[24] = vL; f g = q[18] > 0 ? mn(1, (q[18] + 1.2f) / 4) : 0, on = q[25], gas = in[0] * on; if (Ay[1] < 0.2f) g = 0;
  f top = gas < 0 ? in[4] * 0.62f : in[4], F = 0;
  if (gas > 0.02f) F = vF < -0.5f ? 15 * gas : in[3] * gas * cl((top - vF) * 0.35f, -0.3f, 1); else if (gas < -0.02f) F = vF > 0.5f ? 15 * gas : in[3] * 0.85f * gas * cl((top + vF) * 0.35f, -0.3f, 1); else F = -cl(vF * 0.9f, -2.2f, 2.2f);
  if (in[6] > 0) F = -cl(vF * 8, -13, 13); if (!on) F = -cl(vF * 2, -5, 5);
  f mu = in[5] * (in[2] > 0 ? 3.6f : 10.5f); if (in[2] > 0) F -= cl(vF * 0.7f, -4, 4);
  F *= g; f Lt = cl(-vL * 9, -mu, mu) * g, st = in[1], sp = cl(vF * 0.36f, -2.1f, 2.3f), wt = -st * sp * (in[2] > 0 ? 1.45f : 1);
  f yaw = cl((wt - wy) * 11, -16, 16) * g, roll = 0, pitch = 0; if (!on) yaw *= 0.2f;
  if (g > 0.4f) { roll = -Lt * 0.5f; pitch = F * 0.22f; }
  q[26] = q[18] == 0 ? q[26] + h : 0;
  if (Ay[1] < 0.35f && q[2 + 2] * q[4] < 9) q[23] += h; else if (Ay[1] > 0.75f) q[23] = 0;
  if (on && q[23] > 1.1f) { /* the car turns itself back on its wheels */
    f s = Az[1] >= 0 ? 1 : -1; if (Ay[1] < -0.9f && ab(wx) > 0.4f) s = wx > 0 ? 1 : -1; roll = s * 24 - wx * 2.5f; if (Ay[1] < 0.1f && q[4] < 1.5f && q[1] < height(q[0], q[2]) + 1.4f) a[1] += 14; q[23] += h; if (q[23] > 3) q[23] = 0.4f; }
  else if (q[18] == 0 && Ay[1] > 0.1f) { roll += Az[1] * 14 - wx * 2.2f; pitch += -Ax[1] * 5 - wz * 1.4f; yaw = -st * 1.5f - wy * 0.6f; }
  for (int k = 0; k < 3; k++) { a[k] += Ax[k] * F + Az[k] * Lt; al[k] = Ax[k] * roll + Ay[k] * yaw + Az[k] * pitch; }
  a[1] = a[1] > 0 && q[23] < 1 ? mn(a[1], 4) : a[1];
}

/* Contact with a shape. Gives the depth and the direction out of the shape. */
static f shape(const f *s, const f *p, f r, f *n) {
  int t = (int)s[0]; f d[3] = { p[0] - s[1], p[1] - s[2], p[2] - s[3] };
  if (t == 1 || t == 5) { f R = s[7] + r, l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; if (l > R * R) return 0; l = sq(l) + 1e-6f; for (int k = 0; k < 3; k++) n[k] = d[k] / l; return R - l; }
  f x = d[0] * s[11] + d[2] * s[12], z = -d[0] * s[12] + d[2] * s[11], y = d[1], m[3] = {0}, e;
  if (t == 2) { f u = cl(x, 0, s[8]), a = x - u, R = s[7] + r, l = a * a + y * y + z * z; if (l > R * R) return 0; l = sq(l) + 1e-6f; m[0] = a / l; m[1] = y / l; m[2] = z / l; e = R - l; }
  else if (t == 6) { f R = s[7] + r, l = x * x + z * z; if (l > R * R || ab(y) > s[9] + r) return 0; l = sq(l) + 1e-6f; n[0] = d[0] / l; n[1] = 0; n[2] = d[2] / l; return R - l; }
  else if (t == 3) { f a = s[8] + r - ab(x), b = s[9] + r - ab(y), c = s[10] + r - ab(z); if (a <= 0 || b <= 0 || c <= 0) return 0; if (b < a * 1.6f && b < c * 1.6f) { m[1] = y < 0 ? -1 : 1; e = b; } else if (a < c) { m[0] = x < 0 ? -1 : 1; e = a; } else { m[2] = z < 0 ? -1 : 1; e = c; } }
  else if (t == 4) { /* ramp: the low end is at -x */
    f a = s[8] - x, c = s[10] - ab(z), u = (x + s[8]) / (2 * s[8]); if (a <= 0 || c <= 0 || u <= 0) return 0; f top = 2 * s[9] * u + r, b = top - (y + s[9]); if (b <= 0 || b > 2.2f) return 0; f sl = s[9] / s[8], q = 1 / sq(1 + sl * sl); if (b < 0.4f || (b < a && b < c)) { m[0] = -sl * q; m[1] = q; e = b * q; } else if (a < c) { m[0] = 1; e = a; } else { m[2] = z < 0 ? -1 : 1; e = c; } }
  else return 0;
  n[0] = m[0] * s[11] - m[2] * s[12]; n[1] = m[1]; n[2] = m[0] * s[12] + m[2] * s[11]; return e;
}
/* The speed of the full car against a thing decides if a contact is an impact. */
static inline void impact(int c, const f *n, const f *vs) { f *q = C[c], v = 0; for (int k = 0; k < 3; k++) v -= (q[3 + k] - vs[k]) * n[k]; if (v > 2.8f) q[27] = 0.1f; }
static inline void report(int c, int j, f imp, const f *p, f v) { f *q = Hit[c][j]; q[0] += imp; if (v > q[4]) { q[4] = v; q[1] = p[0]; q[2] = p[1]; q[3] = p[2]; } }

/* Move a node out. The speed after the contact has a limit, so a deep contact does not throw the car. */
static inline f out(f *x, f *o, const f *n, f d, const f *vs, f h, f mu, f lim) {
  f vn = 0, u[3]; for (int k = 0; k < 3; k++) { u[k] = x[k] - o[k] - vs[k] * h; vn += u[k] * n[k]; }
  d = mn(d, mx(0, -vn) + lim * h); f dv = d, t2 = 0, t[3]; for (int k = 0; k < 3; k++) { t[k] = u[k] - vn * n[k]; t2 += t[k] * t[k]; }
  f fr = mu > 0 ? mn(1, mu * dv / (sq(t2) + 1e-9f)) : 0; for (int k = 0; k < 3; k++) { x[k] += n[k] * d; o[k] += t[k] * fr; } return dv / h;
}

BIG static void ground(int c, f h) {
  f (*x)[4] = X[c], (*o)[4] = O[c]; int n = cnt[0], hub = cnt[5], pit = Par[0] > 0.5f; f Rp = Par[1], z0[3] = {0}, up[3] = {0, 1, 0}; int wh = 0;
  f nx, nz, gd = wall(C[c][0], C[c][2], &nx, &nz); int nearw = gd < 4.5f, nearp = pit && C[c][0] * C[c][0] + C[c][2] * C[c][2] < (Rp + 4) * (Rp + 4);
  f imp = 0, wimp = 0, wv = 0, wp[3] = {0};
  for (int i = 0; i < n; i++) { int p = Pt[i]; if (Frz[c][p]) continue; f *q = x[i], r = Rd[i];
    if (nearp) { f l = q[0] * q[0] + q[2] * q[2]; if (l < Rp * Rp) { if (q[1] < -9) q[1] = o[i][1] = -9; continue; } if (q[1] < -0.35f && l < (Rp + 1.5f) * (Rp + 1.5f)) { l = sq(l); f m[3] = { -q[0] / l, 0, -q[2] / l }; out(q, o[i], m, l - Rp + 0.02f, z0, h, 0.4f, 0.5f); continue; } }
    f gy = height(q[0], q[2]) + r, d = gy - q[1]; if (i >= hub && d > -0.05f && On[c][p]) wh |= 1 << (p & 3); if (d > 0) { if (i >= hub) { out(q, o[i], up, d, z0, h, On[c][p] ? 0 : 0.02f, 0.25f); } else { impact(c, up, z0); imp += M[i] * out(q, o[i], up, d, z0, h, 0.28f, 0.6f); } }
    if (nearw || !On[c][p]) { f d2 = wall(q[0], q[2], &nx, &nz) - r - 0.25f; if (d2 < 0) { f m[3] = { nx, 0, nz }, k = out(q, o[i], m, -d2, z0, h, 0.25f, 1.5f); impact(c, m, z0); wimp += M[i] * k; if (k > wv) { wv = k; wp[0] = q[0]; wp[1] = q[1]; wp[2] = q[2]; } } } }
  C[c][18] = (wh & 1) + (wh >> 1 & 1) + (wh >> 2 & 1) + (wh >> 3 & 1);
  if (wimp > 0) report(c, 5, wimp, wp, wv); if (imp > 0) report(c, 6, imp, C[c], imp * 1e-3f);
}

BIG static void shapes(int c, f h) {
  f (*x)[4] = X[c], (*o)[4] = O[c];
  for (int j = 0; j < MS; j++) { f *s = S[j]; int t = (int)s[0]; if (!t) continue; f R = 3.6f + s[7] + (t == 2 ? s[8] : t >= 3 && t != 5 ? sq(s[8] * s[8] + s[9] * s[9] + s[10] * s[10]) : 0), dx = C[c][0] - s[1], dy = C[c][1] - s[2], dz = C[c][2] - s[3]; if (dx * dx + dy * dy + dz * dz > R * R) continue;
    if (t == 6) { for (int i = 0; i < cnt[0]; i++) { f n[3]; if (!Frz[c][Pt[i]] && shape(s, x[i], Rd[i], n) > 0) { s[15] = c + 1; break; } } continue; }
    f imp = 0, bv = 0, hv = 0, bp[3] = {0}; int tot = cnt[0] + (t == 4 ? 0 : cnt[3]);
    for (int i = 0; i < tot; i++) { f n[3], d, vs[3];
      if (i < cnt[0]) { if (Frz[c][Pt[i]]) continue; f *q = x[i]; d = shape(s, q, i >= cnt[5] && t != 4 ? 0.3f : Rd[i], n); if (d <= 0) continue;
        f rx = q[0] - s[1], rz = q[2] - s[3]; vs[0] = s[4] + s[13] * rz; vs[1] = s[5]; vs[2] = s[6] - s[13] * rx; { f z = 0; for (int k = 0; k < 3; k++) z -= (C[c][3 + k] - vs[k]) * n[k]; if (z > hv) hv = z; }
        f k = 1; if (t == 5) k = W[i] / (W[i] + 1 / s[14]); f dv = out(q, o[i], n, d * k, vs, h, i >= cnt[5] && t == 4 ? 0 : 0.35f, 1.5f); imp += M[i] * dv; if (dv > bv) { bv = dv; bp[0] = q[0]; bp[1] = q[1]; bp[2] = q[2]; }
        if (t == 5) for (int a = 0; a < 3; a++) s[4 + a] -= n[a] * M[i] * dv / s[14];
        if (t == 4 && i >= cnt[5]) C[c][18] = mx(C[c][18], 3); }
      else { u16 *fn = Fn[i - cnt[0]]; if (Frz[c][Pt[fn[0]]]) continue; f q[3]; for (int k = 0; k < 3; k++) q[k] = (x[fn[0]][k] + x[fn[1]][k] + x[fn[2]][k] + x[fn[3]][k]) * 0.25f; d = shape(s, q, 0, n); if (d <= 0) continue;
        f rx = q[0] - s[1], rz = q[2] - s[3]; vs[0] = s[4] + s[13] * rz; vs[1] = s[5]; vs[2] = s[6] - s[13] * rx; { f z = 0; for (int k = 0; k < 3; k++) z -= (C[c][3 + k] - vs[k]) * n[k]; if (z > hv) hv = z; } for (int k = 0; k < 4; k++) { f dv = out(x[fn[k]], o[fn[k]], n, d, vs, h, 0, 1.5f); imp += M[fn[k]] * dv; if (t == 5) for (int a = 0; a < 3; a++) s[4 + a] -= n[a] * M[fn[k]] * dv / s[14]; if (dv > bv) { bv = dv; bp[0] = q[0]; bp[1] = q[1]; bp[2] = q[2]; } } } }
    if (imp > 0) { if (hv > 2.8f) C[c][27] = 0.1f; report(c, 7 + j, imp, bp, bv); s[15] = c + 1; } }
}

/* Find the nodes of one car that are near the faces of a different car. Do this one time in each frame. */
BIG static void near(f dt) {
  nK = 0; int n = cnt[0], nf = cnt[3];
  for (int c = 0; c < NC; c++) { f lo[3] = {1e9f, 1e9f, 1e9f}; for (int i = 0; i < nf; i++) for (int k = 0; k < 3; k++) Fc[c][i][k] = (X[c][Fn[i][0]][k] + X[c][Fn[i][1]][k] + X[c][Fn[i][2]][k] + X[c][Fn[i][3]][k]) * 0.25f; (void)lo; }
  for (int a = 0; a < NC; a++) for (int b = 0; b < NC; b++) { if (a == b || (C[a][21] < 0.5f && C[b][21] < 0.5f)) continue; f *p = C[a], *q = C[b], d2 = 0, rv = 0; for (int k = 0; k < 3; k++) { d2 += (p[k] - q[k]) * (p[k] - q[k]); rv += (p[3 + k] - q[3 + k]) * (p[3 + k] - q[3 + k]); }
    f mg = 0.45f + sq(rv) * dt; if (d2 > (6.2f + mg) * (6.2f + mg)) { continue; }
    for (int i = 0; i < n; i++) { if (Frz[a][Pt[i]]) continue; f *x = X[a][i], ex = x[0] - q[0], ey = x[1] - q[1], ez = x[2] - q[2]; if (ex * ex + ey * ey + ez * ez > (3.1f + mg) * (3.1f + mg)) continue;
      for (int j = 0; j < nf; j++) { f *g = Fc[b][j], u = x[0] - g[0], v = x[1] - g[1], w = x[2] - g[2]; f R = 0.45f + mg; if (u * u + v * v + w * w < R * R && nK < MK && !Frz[b][Pt[Fn[j][0]]]) { Ka[nK] = a; Kb[nK] = b; Kn[nK] = i; Kf[nK++] = j; } } } }
}
BIG static void cars(f h) {
  for (int k = 0; k < nK;) { int a = Ka[k], b = Kb[k], i = Kn[k], bj = -1; f *x = X[a][i], best = 0.62f, bn[3], bw[4], r = i >= cnt[5] ? 0.26f : 0.03f;
    for (; k < nK && Kn[k] == i && Ka[k] == a && Kb[k] == b; k++) { u16 *q = Fn[Kf[k]]; f *A = X[b][q[0]], *B = X[b][q[1]], *D = X[b][q[2]], *E = X[b][q[3]], e1[3], e2[3], p[3], l1 = 0, l2 = 0, u = 0, v = 0;
      for (int t = 0; t < 3; t++) { e1[t] = (B[t] + E[t] - A[t] - D[t]) * 0.5f; e2[t] = (D[t] + E[t] - A[t] - B[t]) * 0.5f; p[t] = x[t] - (A[t] + B[t] + D[t] + E[t]) * 0.25f; l1 += e1[t] * e1[t]; l2 += e2[t] * e2[t]; u += p[t] * e1[t]; v += p[t] * e2[t]; }
      u /= l1 + 1e-6f; v /= l2 + 1e-6f; if (ab(u) > 0.56f || ab(v) > 0.56f) continue;
      f m[3] = { e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0] }, l = sq(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]); if (l < 1e-5f) continue; l = Fs[Kf[k]] / l; f d = r - (p[0] * m[0] + p[1] * m[1] + p[2] * m[2]) * l;
      if (d > 0 && d < best) { best = d; bj = Kf[k]; bn[0] = m[0] * l; bn[1] = m[1] * l; bn[2] = m[2] * l; f s = cl(u + 0.5f, 0, 1), t = cl(v + 0.5f, 0, 1); bw[0] = (1 - s) * (1 - t); bw[1] = s * (1 - t); bw[2] = (1 - s) * t; bw[3] = s * t; } }
    if (bj < 0) continue; u16 *q = Fn[bj]; f den = W[i], vr[3], vn = 0; f *o = O[a][i]; for (int t = 0; t < 3; t++) vr[t] = x[t] - o[t];
    for (int j = 0; j < 4; j++) { den += bw[j] * bw[j] * W[q[j]]; for (int t = 0; t < 3; t++) vr[t] -= bw[j] * (X[b][q[j]][t] - O[b][q[j]][t]); } for (int t = 0; t < 3; t++) vn += vr[t] * bn[t];
    best = mn(best, mx(0, -vn) + 0.8f * h); f L = best / den, dv = L, t2 = 0, tv[3]; for (int t = 0; t < 3; t++) { tv[t] = vr[t] - vn * bn[t]; t2 += tv[t] * tv[t]; } f fr = mn(1, 0.3f * best / (sq(t2) + 1e-9f)) / den;
    for (int t = 0; t < 3; t++) { x[t] += bn[t] * L * W[i]; o[t] += tv[t] * fr * W[i]; for (int j = 0; j < 4; j++) { f z = bw[j] * W[q[j]]; X[b][q[j]][t] -= bn[t] * L * z; O[b][q[j]][t] -= tv[t] * fr * z; } }
    f J = dv / h, cv = 0; for (int t = 0; t < 3; t++) cv -= (C[a][3 + t] - C[b][3 + t]) * bn[t]; if (cv > 2.8f) C[a][27] = C[b][27] = 0.1f; report(a, b, J, x, cv); report(b, a, J, x, cv); C[a][21] = C[b][21] = 1;
  }
}

BIG static void solve(int c, f h) {
  f (*x)[4] = X[c], *L = BL[c], yl = Par[2], hd = Par[3], front = 0, rear = 0; int n = cnt[1]; if (C[c][27] <= 0) yl *= 5; /* metal yields only during a real impact */ f soft = Par[9];
  for (int i = 0; i < n; i++) { f *a = x[Ba[i]], *b = x[Bb[i]]; if (Frz[c][Pt[Ba[i]]]) continue; f d0 = b[0] - a[0], d1 = b[1] - a[1], d2 = b[2] - a[2], l = sq(d0 * d0 + d1 * d1 + d2 * d2) + 1e-7f, e = l - L[i], y = By[i] * yl * (1 + 4 * ab(L[i] - B0[i]) / B0[i]);
    if (e > y || e < -y) { f pl = e > 0 ? e - y : e + y, t = L[i] + pl * hd, u = cl(t, B0[i] * 0.3f, B0[i] * 1.45f), g = ab(u - L[i]) / B0[i]; L[i] = u; a[3] = mn(1, a[3] + g * 0.3f); b[3] = mn(1, b[3] + g * 0.3f); g *= B0[i]; if (RX[Ba[i]][0] > 0.75f) front += g; else rear += g; e = l - u; }
    f wa = W[Ba[i]], wb = W[Bb[i]], s = e / ((wa + wb + Bc[i] * soft) * l); d0 *= s; d1 *= s; d2 *= s; a[0] += d0 * wa; a[1] += d1 * wa; a[2] += d2 * wa; b[0] -= d0 * wb; b[1] -= d1 * wb; b[2] -= d2 * wb; }
  C[c][19] += front; C[c][20] += rear;
  n = cnt[2]; f *H = JH[c], js = Par[4] * (C[c][27] <= 0 ? 4 : 1); for (int i = 0; i < n; i++) { if (H[i] <= 0) continue; f *a = x[Ja[i]], *b = x[Jb[i]], d0 = b[0] - a[0], d1 = b[1] - a[1], d2 = b[2] - a[2], l = sq(d0 * d0 + d1 * d1 + d2 * d2) + 1e-6f, e = l - J0[i], q = ab(e) - Js[i] * js; if (q > 0) { H[i] -= q * 16; if (H[i] <= 0) continue; }
    f wa = W[Ja[i]], wb = W[Jb[i]], s = e / ((wa + wb + Jc[i]) * l); d0 *= s; d1 *= s; d2 *= s; a[0] += d0 * wa; a[1] += d1 * wa; a[2] += d2 * wa; b[0] -= d0 * wb; b[1] -= d1 * wb; b[2] -= d2 * wb; }
}
/* A cell must not turn inside out. */
BIG static void guard(int c) {
  f (*x)[4] = X[c]; for (int i = 0; i < cnt[4]; i++) { u16 *q = Qn[i]; if (Frz[c][Pt[q[0]]]) continue; f E[3][3] = {{0}}; for (int j = 0; j < 8; j++) { f *p = x[q[j]]; for (int u = 0; u < 3; u++) { f s = j >> u & 1 ? 0.25f : -0.25f; E[u][0] += s * p[0]; E[u][1] += s * p[1]; E[u][2] += s * p[2]; } }
    f cx = E[1][1] * E[2][2] - E[1][2] * E[2][1], cy = E[1][2] * E[2][0] - E[1][0] * E[2][2], cz = E[1][0] * E[2][1] - E[1][1] * E[2][0], v = (E[0][0] * cx + E[0][1] * cy + E[0][2] * cz) * (Qv[i] < 0 ? -1 : 1), v0 = ab(Qv[i]); if (v > 0.22f * v0) continue;
    int w = 0; f sm = 1e9f; for (int u = 0; u < 3; u++) { f l = E[u][0] * E[u][0] + E[u][1] * E[u][1] + E[u][2] * E[u][2]; if (l < sm) { sm = l; w = u; } } /* push the two nearest faces apart */
    f *a = E[(w + 1) % 3], *b = E[(w + 2) % 3], m[3] = { a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0] }, A = sq(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]); if (A < 1e-5f) continue; f need = cl((0.24f * v0 - v) / A, 0, 0.03f) * (Qv[i] < 0 ? -1 : 1) * 0.5f / A;
    for (int j = 0; j < 8; j++) { f s = (j >> w & 1 ? need : -need); f *p = x[q[j]]; p[0] += m[0] * s; p[1] += m[1] * s; p[2] += m[2] * s; f *o = O[c][q[j]]; o[0] += m[0] * s * 0.8f; o[1] += m[1] * s * 0.8f; o[2] += m[2] * s * 0.8f; } }
}

EX void step(int ns, f h) {
  near(ns * h); f G = Par[8];
  for (int it = 0; it < ns; it++) {
    for (int j = 0; j < MS; j++) { f *s = S[j]; if (!s[0]) continue; if ((int)s[0] == 5) { s[5] -= G * h; f y = height(s[1], s[3]) + s[7]; if (Par[0] > 0.5f && s[1] * s[1] + s[3] * s[3] < Par[1] * Par[1]) y = -20; if (s[2] < y) { s[2] = y; if (s[5] < 0) s[5] *= -0.25f; } f nx, nz, d = wall(s[1], s[3], &nx, &nz) - s[7]; if (d < 0) { f v = s[4] * nx + s[6] * nz; s[1] -= nx * d; s[3] -= nz * d; if (v < 0) { s[4] -= 1.75f * v * nx; s[6] -= 1.75f * v * nz; } } }
      s[1] += s[4] * h; s[2] += s[5] * h; s[3] += s[6] * h; if (s[13]) { f a = s[13] * h, x = s[11] + s[12] * a, z = s[12] - s[11] * a, l = 1 / sq(x * x + z * z); s[11] = x * l; s[12] = z * l; } }
    for (int c = 0; c < NC; c++) { if (C[c][21] < 0.5f) continue; if (!(it & 1)) frame(c); f a[3], al[3], *q = C[c]; drive(c, h, a, al); q[27] -= h; f damp = it & 1 ? 0 : 0.02f;
      for (int i = 0; i < cnt[0]; i++) { int p = Pt[i]; f *x = X[c][i], *v = V[c][i], *o = O[c][i]; if (Frz[c][p]) { for (int k = 0; k < 3; k++) { o[k] = x[k]; v[k] = 0; } continue; }
        if (On[c][p]) { f r[3] = { x[0] - q[0], x[1] - q[1], x[2] - q[2] }; f rv[3] = { q[3] + q[16] * r[2] - q[17] * r[1], q[4] + q[17] * r[0] - q[15] * r[2], q[5] + q[15] * r[1] - q[16] * r[0] }; if (damp) for (int k = 0; k < 3; k++) v[k] += (rv[k] - v[k]) * damp; v[0] += (a[0] + al[1] * r[2] - al[2] * r[1]) * h; v[1] += (a[1] + al[2] * r[0] - al[0] * r[2]) * h; v[2] += (a[2] + al[0] * r[1] - al[1] * r[0]) * h; }
        v[1] -= G * h; f s2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2]; if (s2 > 1600) { f k = 40 / sq(s2); v[0] *= k; v[1] *= k; v[2] *= k; }
        for (int k = 0; k < 3; k++) { o[k] = x[k]; x[k] += v[k] * h; } }
      solve(c, h); guard(c); }
    cars(h); f ih = 1 / h;
    for (int c = 0; c < NC; c++) { if (C[c][21] < 0.5f) continue; shapes(c, h); ground(c, h); for (int i = 0; i < cnt[0]; i++) for (int k = 0; k < 3; k++) V[c][i][k] = (X[c][i][k] - O[c][i][k]) * ih; }
  }
  for (int c = 0; c < NC; c++) frame(c);
}
/* An explosion. The parts that are nearest get the most speed. */
EX void blast(f x, f y, f z, f R, f v) {
  for (int c = 0; c < NC; c++) { f ex = C[c][0] - x, ez = C[c][2] - z; if (ex * ex + ez * ez > (R + 3) * (R + 3)) continue; C[c][21] = 1; for (int i = 0; i < cnt[0]; i++) { if (Frz[c][Pt[i]]) continue; f *p = X[c][i], d[3] = { p[0] - x, p[1] - y + 0.7f, p[2] - z }, l = sq(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) + 1e-3f; if (l > R) continue; f k = v * (1 - l / R) / l; for (int t = 0; t < 3; t++) V[c][i][t] += d[t] * k; } }
  for (int j = 0; j < MS; j++) if ((int)S[j][0] == 5) { f *s = S[j], dx = s[1] - x, dz = s[3] - z, l = sq(dx * dx + dz * dz) + 1e-3f; if (l < R + 2) { s[4] += dx / l * 5; s[6] += dz / l * 5; s[5] += 3; } }
}
/* Add one speed to a full car. */
EX void kick(int c, f x, f y, f z) { for (int i = 0; i < cnt[0]; i++) if (On[c][Pt[i]]) { V[c][i][0] += x; V[c][i][1] += y; V[c][i][2] += z; } }
/* Put a car in the arena in its first shape. */
EX void place(int c, f x, f z, f cs, f s) {
  f y = height(x, z) + 0.03f; for (int i = 0; i < cnt[0]; i++) { f *r = RX[i]; X[c][i][0] = x + r[0] * cs - r[2] * s; X[c][i][1] = y + r[1]; X[c][i][2] = z + r[0] * s + r[2] * cs; X[c][i][3] = 0; for (int k = 0; k < 3; k++) { V[c][i][k] = 0; O[c][i][k] = X[c][i][k]; } }
  for (int i = 0; i < cnt[1]; i++) BL[c][i] = B0[i]; for (int i = 0; i < cnt[2]; i++) JH[c][i] = 1; for (int i = 0; i < 16; i++) { On[c][i] = 1; Frz[c][i] = 0; } for (int i = 0; i < 32; i++) C[c][i] = 0; C[c][21] = C[c][25] = 1; frame(c);
}
EX void clearHits(void) { for (int c = 0; c < NC; c++) for (int j = 0; j < 8 + MS; j++) { Hit[c][j][0] = Hit[c][j][4] = 0; } }
