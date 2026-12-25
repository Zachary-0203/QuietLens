import * as THREE from 'three';

/**
 * Sculpted clay: turns a signed distance function into one continuous, smooth
 * mesh (surface nets), so a form can be blended, creased and rolled like clay
 * instead of being assembled from visible balls and rings.
 *
 * Normals come from the distance field itself, and soft contact shading is
 * baked into the vertex colours (folds and undersides go a little deeper and
 * warmer), which is what gives the portfolio pictures their "one lump of
 * vinyl" look at no per-frame cost.
 */

// --- distance helpers (plain numbers: these run a few hundred thousand times) ---
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Blend two forms; k is the width of the fillet between them. */
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ellipsoid = (x, y, z, rx, ry, rz) => {
  const k0 = Math.hypot(x / rx, y / ry, z / rz);
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
export const capsule = (x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - mix(ra, rb, t);
};
export const roundBox = (x, y, z, hx, hy, hz, r) => {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
/** Smooth profile lookup without ripples (monotone cubic): keys = [[x, y], …] sorted by x. */
export function profile(keys) {
  const n = keys.length;
  const dx = [], sl = [], m = [];
  for (let i = 0; i < n - 1; i++) { dx.push(keys[i + 1][0] - keys[i][0]); sl.push((keys[i + 1][1] - keys[i][1]) / dx[i]); }
  m.push(sl[0]);
  for (let i = 1; i < n - 1; i++) m.push(sl[i - 1] * sl[i] <= 0 ? 0 : (2 * sl[i - 1] * sl[i]) / (sl[i - 1] + sl[i]));
  m.push(sl[n - 2]);
  return (x) => {
    if (x <= keys[0][0]) return keys[0][1];
    if (x >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (x > keys[i + 1][0]) i++;
    const h = dx[i], t = (x - keys[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * keys[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * keys[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

/**
 * @param {(x:number,y:number,z:number)=>number} sdf
 * @param {{min:number[], max:number[], cell:number, tint?:(x,y,z,n,out:number[])=>void, ao?:number, aoSdf?:Function}} opts
 */
export function sculpt(sdf, { min, max, cell, tint, ao = 1, aoSdf = sdf }) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const [nx, ny, nz] = n;
  const field = new Float32Array(nx * ny * nz).fill(1);
  const at = (i, j, k) => i + nx * (j + ny * k);

  // Coarse pass first: only blocks near the surface are sampled finely.
  const B = 4;
  const reach = cell * B * 1.25;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = sdf(min[0] + (i + B / 2) * cell, min[1] + (j + B / 2) * cell, min[2] + (k + B / 2) * cell);
    const near = Math.abs(c) < reach;
    for (let kk = k; kk < Math.min(k + B, nz); kk++) for (let jj = j; jj < Math.min(j + B, ny); jj++) for (let ii = i; ii < Math.min(i + B, nx); ii++) {
      field[at(ii, jj, kk)] = near ? sdf(min[0] + ii * cell, min[1] + jj * cell, min[2] + kk * cell) : c;
    }
  }

  // Surface nets: one vertex per crossed cell, one quad per crossed edge.
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const corner = [];
  for (let c = 0; c < 8; c++) corner.push([c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  const edges = [];
  for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) if ([1, 2, 4].includes(a ^ b)) edges.push([a, b]);
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) {
      v[c] = field[at(i + corner[c][0], j + corner[c][1], k + corner[c][2])];
      if (v[c] < 0) mask |= 1 << c;
    }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of edges) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += mix(corner[a][0], corner[b][0], t); sy += mix(corner[a][1], corner[b][1], t); sz += mix(corner[a][2], corner[b][2], t);
      m++;
    }
    vert[at(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / m) * cell, min[1] + (j + sy / m) * cell, min[2] + (k + sz / m) * cell);
  }
  const index = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = field[at(i, j, k)] < 0;
    if (s !== field[at(i + 1, j, k)] < 0) quad(vert[at(i, j - 1, k - 1)], vert[at(i, j, k - 1)], vert[at(i, j, k)], vert[at(i, j - 1, k)], !s);
    if (s !== field[at(i, j + 1, k)] < 0) quad(vert[at(i - 1, j, k - 1)], vert[at(i - 1, j, k)], vert[at(i, j, k)], vert[at(i, j, k - 1)], !s);
    if (s !== field[at(i, j, k + 1)] < 0) quad(vert[at(i - 1, j - 1, k)], vert[at(i, j - 1, k)], vert[at(i, j, k)], vert[at(i - 1, j, k)], !s);
  }

  const count = pos.length / 3;
  const P = new Float32Array(pos);
  const N = new Float32Array(count * 3);
  const C = new Float32Array(count * 3);
  const e = cell * 0.6;
  const col = [1, 1, 1];
  for (let q = 0; q < count; q++) {
    let x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2];
    let gx = 0, gy = 0, gz = 0;
    for (let pass = 0; pass < 2; pass++) {
      gx = sdf(x + e, y, z) - sdf(x - e, y, z);
      gy = sdf(x, y + e, z) - sdf(x, y - e, z);
      gz = sdf(x, y, z + e) - sdf(x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1;
      gx /= l; gy /= l; gz /= l;
      if (pass === 0) { // slide the vertex onto the true surface
        const d = clamp(sdf(x, y, z) / Math.max(l / (2 * e), 0.4), -cell * 0.5, cell * 0.5);
        x -= gx * d; y -= gy * d; z -= gz * d;
      }
    }
    P[q * 3] = x; P[q * 3 + 1] = y; P[q * 3 + 2] = z;
    N[q * 3] = gx; N[q * 3 + 1] = gy; N[q * 3 + 2] = gz;
    let occ = 0;
    if (ao > 0) {
      let w = 1;
      for (let s = 1; s <= 5; s++) {
        const h = 0.012 * s * s * 0.6 + 0.006;
        occ += w * Math.max(0, h - aoSdf(x + gx * h, y + gy * h, z + gz * h)) / h;
        w *= 0.72;
      }
      occ = clamp(occ * 0.3 * ao, 0, 0.62);
    }
    col[0] = col[1] = col[2] = 1;
    tint?.(x, y, z, [gx, gy, gz], col);
    // shaded folds lose blue and green faster than red: warm, never grey
    C[q * 3] = col[0] * (1 - occ * 0.86); C[q * 3 + 1] = col[1] * (1 - occ); C[q * 3 + 2] = col[2] * (1 - occ * 1.02);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  geo.setIndex(count > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  return geo;
}
