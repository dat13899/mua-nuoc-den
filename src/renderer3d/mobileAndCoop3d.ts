// Pack C — 3D Co-op Multiplayer (2-4 players via existing netClient.ts) & Mobile Touch Controls.

import * as THREE from 'three';
import { CoopClient, makeBrowserCoopSocket } from '../netClient';

export class Coop3DManager {
  private client: CoopClient | null = null;
  private peers = new Map<number, THREE.Group>();
  private group = new THREE.Group();
  public roomCode = '';

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.group);
  }

  connect(roomCode: string, onStatus: (msg: string) => void): string {
    this.disconnect();
    const code = (roomCode || 'HN2026').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'HN2026';
    this.roomCode = code;
    const baseUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_COOP_URL || 'wss://coop.btdat.io.vn';
    const c = new CoopClient(makeBrowserCoopSocket);
    c.onState = (st) => {
      if (st === 'open') onStatus(`🤝 Đã vào phòng Co-op 3D: ${code} (mở thêm tab cùng mã để test!)`);
      else if (st === 'error') onStatus(`⚠️ Chế độ Co-op cục bộ (${code})`);
    };
    c.connect(baseUrl, code, 'Người sống sót 3D');
    this.client = c;
    return code;
  }

  tick(_dt: number, x: number, z: number, hp: number, _kills: number): void {
    if (!this.client) return;
    this.client.sendPos(performance.now(), x, z, 0, 1, Math.round(hp), true);
    const list = this.client.others();
    const aliveIds = new Set(list.map((p) => p.id));
    for (const [id, mesh] of this.peers) {
      if (!aliveIds.has(id)) {
        this.group.remove(mesh);
        this.peers.delete(id);
      }
    }
    for (const p of list) {
      let m = this.peers.get(p.id);
      if (!m) {
        m = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.38, 0.85, 5, 8),
          new THREE.MeshLambertMaterial({ color: 0x00d2d3 }),
        );
        body.position.y = 0.88;
        body.castShadow = true;
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 8, 8),
          new THREE.MeshLambertMaterial({ color: 0xf7d37a }),
        );
        head.position.y = 1.66;
        m.add(body, head);
        this.group.add(m);
        this.peers.set(p.id, m);
      }
      m.position.set(p.x, 0, p.y);
    }
  }

  peerCount(): number {
    return this.peers.size;
  }

  disconnect(): void {
    this.client?.disconnect();
    this.client = null;
    for (const m of this.peers.values()) this.group.remove(m);
    this.peers.clear();
    this.roomCode = '';
  }
}

/** Virtual joystick + action buttons for mobile/touch screens. */
export function initMobileTouch3D(callbacks: {
  onMove: (dx: number, dz: number) => void;
  onAttack: () => void;
  onInteract: () => void;
  onVehicle: () => void;
  onMolotov: () => void;
  /** UI đợt 6 — nút CHẠY (giữ): giữ thì chạy như Shift, nhả thì thôi. */
  onRunHold: (held: boolean) => void;
  /** UI đợt 6 — nút LÉN: bấm 1 lần toggle như Ctrl. */
  onSneakToggle: () => void;
  /** UI đợt 6 — nút XÔ: bấm 1 lần = đòn xô như Space. */
  onShove: () => void;
}): void {
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const wrap = document.getElementById('mobile-touch');
  if (!wrap) return;
  if (isTouch) wrap.style.display = 'flex';

  const joy = document.getElementById('touch-joy');
  const knob = document.getElementById('touch-knob');
  if (joy && knob) {
    let activeId: number | null = null;
    let cx = 0, cy = 0;
    joy.addEventListener('pointerdown', (e) => {
      activeId = e.pointerId;
      const rect = joy.getBoundingClientRect();
      cx = rect.left + rect.width / 2;
      cy = rect.top + rect.height / 2;
      joy.setPointerCapture(e.pointerId);
    });
    joy.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const r = 42;
      const d = Math.hypot(dx, dy);
      const cl = Math.min(r, d);
      const nx = d > 4 ? (dx / d) * (cl / r) : 0;
      const ny = d > 4 ? (dy / d) * (cl / r) : 0;
      knob.style.transform = `translate(${nx * r}px, ${ny * r}px)`;
      callbacks.onMove(nx, ny);
    });
    const endJoy = (e: PointerEvent): void => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      knob.style.transform = 'translate(0px, 0px)';
      callbacks.onMove(0, 0);
    };
    joy.addEventListener('pointerup', endJoy);
    joy.addEventListener('pointercancel', endJoy);
  }

  document.getElementById('tbtn-atk')?.addEventListener('pointerdown', (e) => { e.preventDefault(); callbacks.onAttack(); });
  document.getElementById('tbtn-e')?.addEventListener('pointerdown', (e) => { e.preventDefault(); callbacks.onInteract(); });
  document.getElementById('tbtn-v')?.addEventListener('pointerdown', (e) => { e.preventDefault(); callbacks.onVehicle(); });
  document.getElementById('tbtn-g')?.addEventListener('pointerdown', (e) => { e.preventDefault(); callbacks.onMolotov(); });
  // UI đợt 6 — CHẠY / LÉN / XÔ (xem index.html #mobile-touch): CHẠY là
  // nút giữ — pointerup/cancel/leave đều nhả để không kẹt trạng thái
  // chạy khi ngón tay trượt ra ngoài nút; LÉN/XÔ bấm 1 lần là xong.
  const runBtn = document.getElementById('tbtn-run');
  if (runBtn) {
    runBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); callbacks.onRunHold(true); });
    const releaseRun = (e: PointerEvent): void => { e.preventDefault(); callbacks.onRunHold(false); };
    runBtn.addEventListener('pointerup', releaseRun);
    runBtn.addEventListener('pointercancel', releaseRun);
    runBtn.addEventListener('pointerleave', releaseRun);
  }
  document.getElementById('tbtn-sneak')?.addEventListener('pointerdown', (e) => { e.preventDefault(); callbacks.onSneakToggle(); });
  document.getElementById('tbtn-shove')?.addEventListener('pointerdown', (e) => { e.preventDefault(); callbacks.onShove(); });
}
