import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ArrowUpDown, BookOpen, Eye, Layers, Plus, RotateCw, Sparkles } from 'lucide-react';
import type { BookRecord, Bookshelf, ShelfMode } from '../types.ts';
import { hexToHue } from '../utils/libraryHelpers.ts';

interface Bookshelf3DViewProps {
  books: BookRecord[];
  shelves: Bookshelf[];
  activeShelfId: string;
  onSelectShelf: (shelfId: string) => void;
  onCreateShelf: (shelf: Omit<Bookshelf, 'id'>) => void;
  onUpdateShelf: (shelfId: string, updates: Partial<Bookshelf>) => void;
  onOpenBookDetails: (bookId: string) => void;
  onOpenSeriesByIdOrName: (seriesName: string) => void;
}

const WOOD_PALETTES: Record<NonNullable<Bookshelf['woodFinish']>, { base: string; grain: string }> = {
  walnut: { base: '#5E3B23', grain: '#432815' },
  oak: { base: '#A67C52', grain: '#865F3A' },
  mahogany: { base: '#5C231C', grain: '#3D1510' },
  espresso: { base: '#332219', grain: '#21150F' },
};

function makeWoodTexture(finish: NonNullable<Bookshelf['woodFinish']>): THREE.CanvasTexture {
  const pal = WOOD_PALETTES[finish] || WOOD_PALETTES.walnut;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = pal.grain;
  ctx.globalAlpha = 0.25;
  for (let y = 0; y < 256; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(y * 0.1) * 4, 170, y - Math.cos(y * 0.1) * 4, 256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeBookFaceTexture(book: BookRecord, side: 'front' | 'spine' | 'back' | 'pages'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = side === 'spine' ? 128 : 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  const spineColor = book.spineData?.spineColor || book.color || '#7A4E2E';
  const accentColor = book.spineData?.accentColor || '#C29B47';
  const textColor = book.spineData?.textColor || '#FBF8F3';

  if (side === 'pages') {
    ctx.fillStyle = '#EFE6D6';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(122, 104, 90, 0.24)';
    for (let x = 6; x < canvas.width; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  ctx.fillStyle = spineColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle Warm Academia cloth/leather texture
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, 0, canvas.width, 16);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, canvas.height - 20, canvas.width, 20);

  if (side === 'spine') {
    // Gilded horizontal foil bands
    ctx.fillStyle = accentColor;
    ctx.fillRect(10, 26, canvas.width - 20, 4);
    ctx.fillRect(10, canvas.height - 34, canvas.width - 20, 4);

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = textColor;
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const shortTitle = book.title.length > 24 ? `${book.title.slice(0, 22)}…` : book.title;
    ctx.fillText(shortTitle, 0, -6);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = accentColor;
    ctx.fillText(book.author.split(' ').slice(-1)[0] || '', 0, 16);
    ctx.restore();
  } else if (side === 'front') {
    // Frame border & editorial cover art fallback
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 22, canvas.width - 36, canvas.height - 44);

    ctx.fillStyle = textColor;
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'center';
    const words = book.title.split(' ');
    let line = '';
    let y = 135;
    for (const w of words) {
      if ((line + ' ' + w).length > 15) {
        ctx.fillText(line.trim(), canvas.width / 2, y);
        line = w;
        y += 30;
      } else {
        line += ' ' + w;
      }
    }
    if (line.trim()) ctx.fillText(line.trim(), canvas.width / 2, y);

    ctx.fillStyle = accentColor;
    ctx.font = '15px sans-serif';
    ctx.fillText(book.author, canvas.width / 2, canvas.height - 62);
    if (book.series) {
      ctx.font = 'italic 13px Georgia, serif';
      ctx.fillText(
        `${book.series}${book.seriesPosition ? ` #${book.seriesPosition}` : ''}`,
        canvas.width / 2,
        74
      );
    }
  } else {
    // Back cover summary
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 22, canvas.width - 36, canvas.height - 44);
    ctx.fillStyle = textColor;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('EDITION NOTES', canvas.width / 2, 64);

    ctx.font = '12px sans-serif';
    const summary = (book.backCoverText || book.notes || `${book.title} by ${book.author}`).slice(0, 170);
    const words = summary.split(' ');
    let line = '';
    let y = 104;
    for (const w of words) {
      if ((line + ' ' + w).length > 26) {
        ctx.fillText(line.trim(), canvas.width / 2, y);
        line = w;
        y += 18;
        if (y > canvas.height - 70) break;
      } else {
        line += ' ' + w;
      }
    }
    if (line.trim() && y <= canvas.height - 70) ctx.fillText(line.trim(), canvas.width / 2, y);
    if (book.isbn) {
      ctx.fillStyle = accentColor;
      ctx.font = '11px monospace';
      ctx.fillText(`ISBN ${book.isbn}`, canvas.width / 2, canvas.height - 38);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBookMeshGroup(
  book: BookRecord,
  options: { width: number; height: number; depth: number; texturesToDispose: THREE.Texture[] }
): THREE.Mesh {
  const { width, height, depth, texturesToDispose } = options;
  const geom = new THREE.BoxGeometry(width, height, depth);

  const spineTex = makeBookFaceTexture(book, 'spine');
  const frontTex = makeBookFaceTexture(book, 'front');
  const backTex = makeBookFaceTexture(book, 'back');
  const pageTex = makeBookFaceTexture(book, 'pages');
  texturesToDispose.push(spineTex, frontTex, backTex, pageTex);

  // If authentic cover image exists, attempt async texture load on front face
  const frontMat = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.45, metalness: 0.05 });
  if (book.coverUrl) {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      book.coverUrl,
      (loadedTex) => {
        loadedTex.colorSpace = THREE.SRGBColorSpace;
        frontMat.map = loadedTex;
        frontMat.needsUpdate = true;
        texturesToDispose.push(loadedTex);
      },
      undefined,
      () => {
        // Keep generated canvas cover fallback on CORS failure
      }
    );
  }

  // Three.js BoxGeometry material order: [+X right (pages), -X left (spine), +Y top (pages), -Y bottom (pages), +Z front (cover), -Z back (back)]
  const pageMat = new THREE.MeshStandardMaterial({ map: pageTex, roughness: 0.85, metalness: 0.0 });
  const spineMat = new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.42, metalness: 0.08 });
  const backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.5, metalness: 0.04 });

  const mesh = new THREE.Mesh(geom, [pageMat, spineMat, pageMat, pageMat, frontMat, backMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { bookId: book.id };
  return mesh;
}

// ==================== 360° INTERACTIVE 3D BOOK INSPECTOR MODAL ====================
const Book360Modal: React.FC<{
  book: BookRecord;
  onClose: () => void;
  onOpenDetails: () => void;
}> = ({ book, onClose, onOpenDetails }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rotationRef = useRef({ yaw: -0.6, pitch: 0.15, zoom: 3.1 });
  const requestRenderRef = useRef<() => void>(() => {});

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const gl = renderer.getContext();
    const rendererInfo = String(gl.getParameter(gl.RENDERER) || '');
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererInfo);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.5 : 2));
    renderer.setSize(container.clientWidth || 360, container.clientHeight || 360);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EFE6D6');
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 360) / (container.clientHeight || 360),
      0.1,
      50
    );

    const keyLight = new THREE.DirectionalLight('#FFF3DC', 1.6);
    keyLight.position.set(3, 4, 4);
    scene.add(keyLight);
    scene.add(new THREE.AmbientLight('#F4EFE6', 0.85));

    const texturesToDispose: THREE.Texture[] = [];
    const dims = book.spineData?.physicalDimensions || {
      heightMm: 224,
      widthMm: 148,
      depthMm: Math.max(20, Math.round(book.pages / 14 + 6)),
    };
    const scale = 0.0075;
    const bookMesh = createBookMeshGroup(book, {
      width: dims.widthMm * scale,
      height: dims.heightMm * scale,
      depth: Math.max(0.18, dims.depthMm * scale),
      texturesToDispose,
    });
    scene.add(bookMesh);

    let rafId = 0;
    const renderNow = () => {
      rafId = 0;
      bookMesh.rotation.y = rotationRef.current.yaw;
      bookMesh.rotation.x = rotationRef.current.pitch;
      camera.position.set(0, 0.1, rotationRef.current.zoom);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    };

    const scheduleRender = () => {
      if (!rafId) rafId = requestAnimationFrame(renderNow);
    };
    requestRenderRef.current = scheduleRender;
    scheduleRender();

    // Pointer drag for full 360° horizontal & vertical inspection
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const dom = renderer.domElement;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      dom.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      rotationRef.current.yaw += dx * 0.012;
      rotationRef.current.pitch = Math.max(-1.2, Math.min(1.2, rotationRef.current.pitch + dy * 0.01));
      scheduleRender();
    };
    const onUp = (e: PointerEvent) => {
      dragging = false;
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      scheduleRender();
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      if (rafId) cancelAnimationFrame(rafId);
      bookMesh.geometry.dispose();
      if (Array.isArray(bookMesh.material)) bookMesh.material.forEach((m) => m.dispose());
      texturesToDispose.forEach((t) => t.dispose());
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      dom.remove();
    };
  }, [book]);

  const setViewAngle = (yaw: number, pitch = 0.08) => {
    rotationRef.current.yaw = yaw;
    rotationRef.current.pitch = pitch;
    requestRenderRef.current();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
      <div className="clay-surface w-full max-w-[520px] p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="font-mono-stat text-[10px] uppercase text-[var(--accent-walnut)] font-bold">
              360° Physical Edition Inspector
            </span>
            <h3 className="font-editorial text-xl font-bold text-[var(--text-heading)]">{book.title}</h3>
            <p className="text-xs text-[var(--text-muted)]">
              {book.author} · {book.spineData?.method || 'Standard Binding'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="clay-press w-9 h-9 rounded-xl font-bold">
            ✕
          </button>
        </div>

        {/* Dedicated 3D Canvas (No backdrop-blur over canvas) */}
        <div
          ref={mountRef}
          className="w-full h-72 sm:h-80 rounded-2xl overflow-hidden cursor-grab active:cursor-grabbing border border-[var(--warm-border)]"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setViewAngle(0)} className="clay-press px-2.5 py-1.5 rounded-xl">
              Front
            </button>
            <button type="button" onClick={() => setViewAngle(Math.PI / 2)} className="clay-press px-2.5 py-1.5 rounded-xl">
              Spine
            </button>
            <button type="button" onClick={() => setViewAngle(Math.PI)} className="clay-press px-2.5 py-1.5 rounded-xl">
              Back
            </button>
            <button type="button" onClick={() => setViewAngle(-Math.PI / 2)} className="clay-press px-2.5 py-1.5 rounded-xl">
              Pages
            </button>
          </div>
          <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
            <RotateCw className="w-3 h-3" /> Drag to rotate 360°
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenDetails}
          className="clay-walnut-press w-full py-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2"
        >
          <BookOpen className="w-4 h-4" />
          <span>Details</span>
        </button>
      </div>
    </div>
  );
};

// ==================== MAIN 3D THREE.JS BOOKSHELF COMPONENT ====================
export const Bookshelf3DView: React.FC<Bookshelf3DViewProps> = ({
  books,
  shelves,
  activeShelfId,
  onSelectShelf,
  onCreateShelf,
  onUpdateShelf,
  onOpenBookDetails,
  onOpenSeriesByIdOrName,
}) => {
  const shelf = shelves.find((s) => s.id === activeShelfId) || shelves[0];
  const [shelfMode, setShelfMode] = useState<ShelfMode>('spines');
  const [sortOrder, setSortOrder] = useState<'series' | 'title' | 'author' | 'height' | 'color'>('series');
  const [inspectedBookId, setInspectedBookId] = useState<string | null>(null);
  const [showNewShelfModal, setShowNewShelfModal] = useState(false);
  const [newShelfName, setNewShelfName] = useState('');
  const [newShelfWood, setNewShelfWood] = useState<NonNullable<Bookshelf['woodFinish']>>('walnut');

  const mountRef = useRef<HTMLDivElement | null>(null);

  const activeBooks = useMemo(() => books.filter((b) => !b.deletedAt), [books]);

  const shelfBooks = useMemo(() => {
    if (!shelf) return [];
    const list = shelf.bookIds
      .map((id) => activeBooks.find((b) => b.id === id))
      .filter((b): b is BookRecord => Boolean(b));

    const sorted = [...list];
    if (sortOrder === 'series') {
      sorted.sort((a, b) => {
        const sCmp = (a.series || 'zzz').localeCompare(b.series || 'zzz');
        if (sCmp !== 0) return sCmp;
        return parseFloat(a.seriesPosition || '999') - parseFloat(b.seriesPosition || '999');
      });
    } else if (sortOrder === 'title') {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortOrder === 'author') {
      sorted.sort((a, b) => a.author.localeCompare(b.author));
    } else if (sortOrder === 'height') {
      sorted.sort(
        (a, b) =>
          (b.spineData?.physicalDimensions.heightMm || 224) -
          (a.spineData?.physicalDimensions.heightMm || 224)
      );
    } else if (sortOrder === 'color') {
      sorted.sort(
        (a, b) =>
          hexToHue(a.spineData?.spineColor || a.color) -
          hexToHue(b.spineData?.spineColor || b.color)
      );
    }
    return sorted;
  }, [shelf, activeBooks, sortOrder]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !shelf) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const gl = renderer.getContext();
    const rendererInfo = String(gl.getParameter(gl.RENDERER) || '');
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererInfo);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.5 : 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 420);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#E8DEC9');
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 640) / (container.clientHeight || 420),
      0.1,
      60
    );

    const keyLight = new THREE.DirectionalLight('#FFEED4', 1.45);
    keyLight.position.set(2.5, 4.5, 4.5);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const warmSpot = new THREE.PointLight('#FFCF86', shelf.light === 'none' ? 0.3 : 1.1, 12);
    warmSpot.position.set(0, 1.8, 2.2);
    scene.add(warmSpot);
    scene.add(new THREE.AmbientLight('#F4EFE6', 0.65));

    const texturesToDispose: THREE.Texture[] = [];
    const geometriesToDispose: THREE.BufferGeometry[] = [];
    const materialsToDispose: THREE.Material[] = [];

    const woodTex = makeWoodTexture(shelf.woodFinish || 'walnut');
    texturesToDispose.push(woodTex);
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.62, metalness: 0.04 });
    materialsToDispose.push(woodMat);

    // Build Physical Wooden Bookcase Structure (2 tiers)
    const shelfGroup = new THREE.Group();
    const caseWidth = 5.4;
    const caseDepth = 1.1;

    const backGeo = new THREE.BoxGeometry(caseWidth, 3.2, 0.08);
    geometriesToDispose.push(backGeo);
    const backMesh = new THREE.Mesh(backGeo, woodMat);
    backMesh.position.set(0, 0, -caseDepth / 2);
    backMesh.receiveShadow = true;
    shelfGroup.add(backMesh);

    [-caseWidth / 2, caseWidth / 2].forEach((xPos) => {
      const sideGeo = new THREE.BoxGeometry(0.14, 3.2, caseDepth);
      geometriesToDispose.push(sideGeo);
      const side = new THREE.Mesh(sideGeo, woodMat);
      side.position.set(xPos, 0, 0);
      side.castShadow = true;
      side.receiveShadow = true;
      shelfGroup.add(side);
    });

    const tierYPositions = [0.22, -1.18, 1.55];
    tierYPositions.forEach((yPos) => {
      const plankGeo = new THREE.BoxGeometry(caseWidth + 0.14, 0.12, caseDepth + 0.06);
      geometriesToDispose.push(plankGeo);
      const plank = new THREE.Mesh(plankGeo, woodMat);
      plank.position.set(0, yPos, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      shelfGroup.add(plank);
    });

    // Optional Fairy / Strip LED warm light bar under upper shelf
    if (shelf.light !== 'none') {
      const stripGeo = new THREE.BoxGeometry(caseWidth - 0.4, 0.03, 0.04);
      const stripMat = new THREE.MeshBasicMaterial({ color: '#FFE6A8' });
      geometriesToDispose.push(stripGeo);
      materialsToDispose.push(stripMat);
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(0, 1.46, 0.38);
      shelfGroup.add(strip);
    }

    // Place physical 3D books sized from real page counts / physicalDimensions across upper & lower tiers
    const interactiveMeshes: THREE.Mesh[] = [];
    const tier1Count = Math.min(7, Math.ceil(shelfBooks.length / 2) || shelfBooks.length);
    const tiersData = [
      { yBase: 0.28, items: shelfBooks.slice(0, tier1Count) },
      { yBase: -1.12, items: shelfBooks.slice(tier1Count) },
    ];

    tiersData.forEach((tier, tIdx) => {
      let cursorX = -caseWidth / 2 + 0.35;
      tier.items.forEach((b, bIdx) => {
        const dims = b.spineData?.physicalDimensions || {
          heightMm: 220,
          widthMm: 148,
          depthMm: Math.max(20, Math.round(b.pages / 14 + 6)),
        };
        const scale = 0.0044;
        const h = Math.max(0.72, Math.min(1.18, dims.heightMm * scale));
        const w = Math.max(0.45, Math.min(0.75, dims.widthMm * scale));
        const d = Math.max(0.11, Math.min(0.28, dims.depthMm * scale));

        const mesh = createBookMeshGroup(b, {
          width: w,
          height: h,
          depth: d,
          texturesToDispose,
        });

        const showCoverForward =
          shelfMode === 'covers' || (shelfMode === 'hybrid' && bIdx % 3 === 0);

        if (showCoverForward) {
          mesh.rotation.y = 0;
          const stepX = w + 0.12;
          if (cursorX + stepX > caseWidth / 2 - 0.3) return;
          mesh.position.set(cursorX + w / 2, tier.yBase + h / 2, 0.14);
          cursorX += stepX;
        } else {
          // Spine facing camera (+Z): spine is at -X, so rotate Y by +Math.PI/2
          mesh.rotation.y = Math.PI / 2;
          const stepX = d + 0.025;
          if (cursorX + stepX > caseWidth / 2 - 0.45) return;
          mesh.position.set(cursorX + d / 2, tier.yBase + h / 2, 0.12);
          cursorX += stepX;
        }

        geometriesToDispose.push(mesh.geometry);
        if (Array.isArray(mesh.material)) materialsToDispose.push(...mesh.material);
        interactiveMeshes.push(mesh);
        shelfGroup.add(mesh);
      });

      // Add a 3D warm academia decoration (potted plant on tier 1, brass candle on tier 2)
      if (tIdx === 0) {
        const potGeo = new THREE.CylinderGeometry(0.14, 0.1, 0.22, 16);
        const potMat = new THREE.MeshStandardMaterial({ color: '#9C6944', roughness: 0.7 });
        const leafGeo = new THREE.DodecahedronGeometry(0.19, 1);
        const leafMat = new THREE.MeshStandardMaterial({ color: '#384F3E', roughness: 0.65 });
        geometriesToDispose.push(potGeo, leafGeo);
        materialsToDispose.push(potMat, leafMat);
        const pot = new THREE.Mesh(potGeo, potMat);
        pot.position.set(caseWidth / 2 - 0.34, tier.yBase + 0.11, 0.12);
        const leaves = new THREE.Mesh(leafGeo, leafMat);
        leaves.position.set(caseWidth / 2 - 0.34, tier.yBase + 0.32, 0.12);
        shelfGroup.add(pot, leaves);
      } else {
        const baseGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.06, 16);
        const waxGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.22, 16);
        const brassMat = new THREE.MeshStandardMaterial({ color: '#C29B47', metalness: 0.65, roughness: 0.3 });
        const waxMat = new THREE.MeshStandardMaterial({ color: '#FBF8F3', roughness: 0.55 });
        geometriesToDispose.push(baseGeo, waxGeo);
        materialsToDispose.push(brassMat, waxMat);
        const base = new THREE.Mesh(baseGeo, brassMat);
        base.position.set(caseWidth / 2 - 0.34, tier.yBase + 0.03, 0.12);
        const wax = new THREE.Mesh(waxGeo, waxMat);
        wax.position.set(caseWidth / 2 - 0.34, tier.yBase + 0.17, 0.12);
        shelfGroup.add(base, wax);
      }
    });

    scene.add(shelfGroup);

    // Interactive subtle orbit camera state
    let yaw = 0;
    let pitch = 0.05;
    let rafId = 0;
    const renderNow = () => {
      rafId = 0;
      const radius = 5.4;
      camera.position.set(
        Math.sin(yaw) * radius,
        0.3 + pitch * 2.2,
        Math.cos(yaw) * radius
      );
      camera.lookAt(0, -0.35, 0);
      renderer.render(scene, camera);
    };
    const scheduleRender = () => {
      if (!rafId) rafId = requestAnimationFrame(renderNow);
    };
    scheduleRender();

    const dom = renderer.domElement;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let dragging = false;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      dom.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 4) {
        yaw = Math.max(-0.55, Math.min(0.55, yaw - dx * 0.002));
        pitch = Math.max(-0.25, Math.min(0.35, pitch + dy * 0.0015));
        pointerDownPos = { x: e.clientX, y: e.clientY };
        scheduleRender();
      }
    };
    const onUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      dragging = false;
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);
      if (dist < 6) {
        const rect = dom.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactiveMeshes, false);
        if (hits[0]?.object?.userData?.bookId) {
          setInspectedBookId(String(hits[0].object.userData.bookId));
        }
      }
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      scheduleRender();
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      if (rafId) cancelAnimationFrame(rafId);
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
      texturesToDispose.forEach((t) => t.dispose());
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      dom.remove();
    };
  }, [shelf, shelfBooks, shelfMode]);

  const inspectedBook = inspectedBookId ? activeBooks.find((b) => b.id === inspectedBookId) || null : null;

  return (
    <div className="space-y-5">
      {/* Shelf Tabs & Creation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[var(--text-heading)]">3D Bookshelves</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Tap any volume on the shelf for 360° physical inspection before viewing details
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewShelfModal(true)}
          className="clay-walnut-press px-3.5 py-2 rounded-2xl text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>New Bookshelf</span>
        </button>
      </div>

      {/* Bookshelf Selector */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {shelves.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onSelectShelf(s.id)}
            className={`px-4 py-2 rounded-2xl text-xs shrink-0 flex items-center gap-1.5 ${
              s.id === shelf?.id ? 'clay-walnut-press font-semibold' : 'clay-press font-medium'
            }`}
          >
            <span>{s.icon}</span>
            <span>{s.name}</span>
            <span className="font-mono-stat text-[10px] opacity-80">({s.bookIds.length})</span>
          </button>
        ))}
      </div>

      {/* Controls Bar */}
      {shelf && (
        <div className="clay-surface p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[var(--accent-walnut)]" />
            {(['spines', 'covers', 'hybrid'] as ShelfMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setShelfMode(m)}
                className={`px-3 py-1.5 rounded-xl capitalize font-semibold ${
                  shelfMode === m ? 'clay-walnut-press' : 'clay-recess'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <ArrowUpDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as typeof sortOrder)}
                className="clay-press rounded-xl px-2.5 py-1.5 text-xs font-medium outline-none"
              >
                <option value="series">Reading Order</option>
                <option value="title">Title A–Z</option>
                <option value="author">Author</option>
                <option value="height">Physical Height</option>
                <option value="color">Spine Color</option>
              </select>
            </div>

            <select
              value={shelf.woodFinish || 'walnut'}
              onChange={(e) =>
                onUpdateShelf(shelf.id, { woodFinish: e.target.value as Bookshelf['woodFinish'] })
              }
              className="clay-press rounded-xl px-2.5 py-1.5 text-xs font-medium outline-none"
            >
              <option value="walnut">Walnut Wood</option>
              <option value="oak">Warm Oak</option>
              <option value="mahogany">Mahogany</option>
              <option value="espresso">Espresso</option>
            </select>

            <button
              type="button"
              onClick={() =>
                onUpdateShelf(shelf.id, { light: shelf.light === 'none' ? 'strip' : 'none' })
              }
              className={`px-3 py-1.5 rounded-xl font-semibold ${
                shelf.light !== 'none' ? 'clay-honey text-[var(--accent-walnut)]' : 'clay-press'
              }`}
            >
              {shelf.light !== 'none' ? 'Shelf Light On' : 'Shelf Light Off'}
            </button>
          </div>
        </div>
      )}

      {/* Three.js 3D Interactive Bookcase Viewport */}
      <div className="clay-surface p-2 sm:p-3 overflow-hidden">
        <div
          ref={mountRef}
          className="w-full h-[360px] sm:h-[430px] rounded-2xl overflow-hidden cursor-grab active:cursor-grabbing"
        />
      </div>

      {/* Quick Accessible Shelf Volume Index + Series Link */}
      {shelf && (
        <div className="clay-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-editorial text-lg font-bold text-[var(--text-heading)]">{shelf.name}</h3>
              <p className="text-xs text-[var(--text-muted)]">{shelf.desc}</p>
            </div>
            {shelfBooks[0]?.series && (
              <button
                type="button"
                onClick={() => onOpenSeriesByIdOrName(shelfBooks[0].series!)}
                className="clay-press px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
              >
                <Layers className="w-3.5 h-3.5 text-[var(--accent-walnut)]" />
                <span>View Series</span>
              </button>
            )}
          </div>

          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {shelfBooks.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setInspectedBookId(b.id)}
                className="clay-sand rounded-2xl px-3 py-2 text-left shrink-0 min-w-[140px] max-w-[180px] space-y-0.5 hover:brightness-95 transition"
              >
                <p className="font-editorial font-bold text-xs text-[var(--text-heading)] truncate">{b.title}</p>
                <p className="text-[10px] text-[var(--text-muted)] truncate">
                  {b.seriesPosition ? `#${b.seriesPosition} · ` : ''}
                  {b.spineData?.method.split(' ')[1] || 'Auto'} · {b.pages}p
                </p>
              </button>
            ))}
          </div>

          {/* Add additional library books onto this shelf */}
          <div className="pt-2 border-t border-[var(--warm-border)] flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[var(--text-muted)] inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-brass)]" />
              <span>Place volume on shelf:</span>
            </span>
            <select
              defaultValue=""
              onChange={(e) => {
                const bid = e.target.value;
                if (bid && !shelf.bookIds.includes(bid)) {
                  onUpdateShelf(shelf.id, { bookIds: [...shelf.bookIds, bid] });
                }
                e.target.value = '';
              }}
              className="clay-recess rounded-xl px-3 py-1.5 outline-none text-xs"
            >
              <option value="">+ Choose from Library...</option>
              {activeBooks
                .filter((b) => !shelf.bookIds.includes(b.id))
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.author})
                  </option>
                ))}
            </select>
          </div>
        </div>
      )}

      {/* 360° Interactive Book Modal */}
      {inspectedBook && (
        <Book360Modal
          book={inspectedBook}
          onClose={() => setInspectedBookId(null)}
          onOpenDetails={() => {
            const id = inspectedBook.id;
            setInspectedBookId(null);
            onOpenBookDetails(id);
          }}
        />
      )}

      {/* Create New Bookshelf Modal */}
      {showNewShelfModal && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newShelfName.trim()) return;
              onCreateShelf({
                name: newShelfName.trim(),
                desc: 'Custom Warm Academia physical collection.',
                icon: '📚',
                layout: 'normal',
                light: 'strip',
                woodFinish: newShelfWood,
                tiers: [
                  { bookIds: [], stackIds: [], decor: { type: 'plant', scale: 1 } },
                  { bookIds: [], stackIds: [], decor: { type: 'candle', scale: 1 } },
                ],
                bookIds: [],
              });
              setNewShelfName('');
              setShowNewShelfModal(false);
            }}
            className="clay-surface w-full max-w-[400px] p-5 space-y-3.5 text-xs"
          >
            <h3 className="font-editorial text-xl font-bold text-[var(--text-heading)]">Create 3D Bookshelf</h3>
            <div>
              <label className="block font-semibold mb-1">Shelf Name</label>
              <input
                required
                type="text"
                value={newShelfName}
                onChange={(e) => setNewShelfName(e.target.value)}
                placeholder="e.g., Dark Academia Editions"
                className="clay-recess w-full rounded-xl px-3 py-2.5 outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Wood Finish</label>
              <select
                value={newShelfWood}
                onChange={(e) => setNewShelfWood(e.target.value as NonNullable<Bookshelf['woodFinish']>)}
                className="clay-recess w-full rounded-xl px-3 py-2.5 outline-none"
              >
                <option value="walnut">Walnut</option>
                <option value="oak">Warm Oak</option>
                <option value="mahogany">Mahogany</option>
                <option value="espresso">Espresso</option>
              </select>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewShelfModal(false)}
                className="clay-press flex-1 py-2.5 rounded-2xl font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="clay-walnut-press flex-1 py-2.5 rounded-2xl font-semibold">
                Create Shelf
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
