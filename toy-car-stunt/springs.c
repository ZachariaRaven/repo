/* Toy car stunt: the hot loops of ../toy-car-lab/engine.js (springs and guard) for WebAssembly.
 * Keep the two versions equal. If WebAssembly is not available, the game uses the JavaScript version. */
typedef double D; typedef unsigned short U16; typedef unsigned char U8;
#define N(f) __attribute__((export_name(#f)))
extern unsigned char __heap_base;
N(heap) int heap(void) { return (int)&__heap_base; }
N(springs) int springs(int nb, const D *restrict x, const D *restrict v, D *restrict f, const U16 *restrict ba, const U16 *restrict bb, const D *restrict k, const D *restrict c, D *restrict L, const D *restrict L0, const D *restrict Fy, D *restrict Y, D *restrict ep, D *restrict wear, U8 *restrict alive, const U8 *restrict type, D *restrict load, D h, D eb, D hard) {
  int dirty = 0;
  for (int b = 0; b < nb; b++) {
    if (!alive[b]) continue;
    const int i = 3 * ba[b], j = 3 * bb[b];
    const D dx = x[j] - x[i], dy = x[j + 1] - x[i + 1], dz = x[j + 2] - x[i + 2], ux = v[j] - v[i], uy = v[j + 1] - v[i + 1], uz = v[j + 2] - v[i + 2];
    const D l = __builtin_sqrt(dx * dx + dy * dy + dz * dz), rest = L[b], K = k[b], y = Y[b];
    D F = K * (l - rest), A = __builtin_fabs(F), fx, fy, fz;
    if (type[b] == 1) {
      if (A > 0.45 * y) { const D r = A / y, s = r - 0.45; wear[b] += s * s * h * 0.35; if (r > 1 - wear[b]) { alive[b] = 0; dirty = 1; continue; } }
    } else if (A > y && (F > 0 || rest > 0.45 * L0[b])) {
      const D d = (A - y) / K; L[b] += F > 0 ? d : -d; ep[b] += d / L0[b]; F = F > 0 ? y : -y; A = y; Y[b] = Fy[b] * (1 + hard * ep[b]);
      if (ep[b] > (F > 0 ? eb : 2.6 * eb)) { alive[b] = 0; dirty = 1; continue; }
    }
    load[b] = A;
    if (rest < 1e-5) { const D C = c[b]; fx = K * dx + C * ux; fy = K * dy + C * uy; fz = K * dz + C * uz; }
    else { const D q = 1 / (l + 1e-12), s = (F + c[b] * (ux * dx + uy * dy + uz * dz) * q) * q; fx = s * dx; fy = s * dy; fz = s * dz; }
    f[i] += fx; f[i + 1] += fy; f[i + 2] += fz; f[j] -= fx; f[j + 1] -= fy; f[j + 2] -= fz;
  }
  return dirty;
}
N(guard) void guard(int nc, const D *restrict x, D *restrict f, const D *restrict rest, const U16 *restrict cell, const U8 *restrict whole, const D *restrict kc) {
  D e[9];
  for (int c = 0; c < nc; c++) {
    if (!whole[c]) continue; const U16 *n = cell + 8 * c;
    for (int k = 0; k < 9; k++) e[k] = 0;
    for (int m = 0; m < 8; m++) { const D *p = x + 3 * n[m]; for (int u = 0; u < 3; u++) { const D s = (m >> u & 1) ? 0.25 : -0.25; e[3 * u] += s * p[0]; e[3 * u + 1] += s * p[1]; e[3 * u + 2] += s * p[2]; } }
    for (int u = 0; u < 3; u++) {
      const int a = (u + 1) % 3 * 3, b = (u + 2) % 3 * 3, o = 3 * u; const D R = rest[3 * c + u];
      const D nx = e[a + 1] * e[b + 2] - e[a + 2] * e[b + 1], ny = e[a + 2] * e[b] - e[a] * e[b + 2], nz = e[a] * e[b + 1] - e[a + 1] * e[b];
      const D dot = nx * e[o] + ny * e[o + 1] + nz * e[o + 2], l2 = nx * nx + ny * ny + nz * nz;
      if (dot > 0 && dot * dot > R * R * l2) continue;
      const D l = __builtin_sqrt(l2); if (l < 2e-5) continue;
      D p = R - dot / l; if (p > 0.01) p = 0.01; const D S = 0.5 * kc[n[0]] * p / l;
      for (int m = 0; m < 8; m++) { D *q = f + 3 * n[m]; const D g = (m >> u & 1) ? S : -S; q[0] += g * nx; q[1] += g * ny; q[2] += g * nz; }
    }
  }
}
