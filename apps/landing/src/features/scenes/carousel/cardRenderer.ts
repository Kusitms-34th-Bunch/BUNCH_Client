import {
  CustomBlending,
  ImageBitmapLoader,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector4,
  WebGLRenderer,
} from 'three';
import type { StageLayout } from '../lib/stage';
import { CARD, STILL_STRIP, type StripFrame } from './cardStrip';
import { CANVAS_AREA, getFrameCenter } from './carouselLayout';
import { CAROUSEL_PHOTOS, type CarouselPhoto } from './carouselPhotos';

// 화면설계서: 모바일은 휘는 움직임만 쓰고 색번짐은 넣지 않음
const EFFECT: Record<StageLayout, { reach: number; fringe: number }> = {
  desktop: { reach: 460, fringe: 0.13 },
  mobile: { reach: 300, fringe: 0 },
};

/** 카드가 빨려 들어가는 x좌표 */
const SINK_X = 723;
const MAX_PIXEL_RATIO = 2;

// 폰에 가까울수록 가로로 늘어나고 세로로 좁아지며 폰 속으로 들어가는 변형
const VERTEX_SHADER = `
uniform vec4 cardRect;
uniform vec4 view; // 가운데 x, 위 y, 가로 절반, 높이
uniform float reach, warp;
varying vec2 local;
varying float pull;

void main() {
  vec2 corner = vec2(position.x + 0.5, 0.5 - position.y);
  vec2 point = cardRect.xy + corner * cardRect.zw;
  float fromSink = point.x - ${SINK_X.toFixed(1)};
  pull = 0.0;
  if (abs(fromSink) < reach) {
    float near = abs(fromSink) / reach;
    float bent = near - 0.98 * warp * near * (1.0 - near) * (1.0 - near);
    point.x = ${SINK_X.toFixed(1)} + sign(fromSink) * reach * bent;
    pull = (1.0 - near) * warp;
  }
  float squash = 1.0 - 0.72 * pull * pull * (3.0 - 2.0 * pull);
  float middle = cardRect.y + cardRect.w * 0.5;
  point.y = middle + (point.y - middle) * squash;
  local = corner;
  gl_Position = vec4((point.x - view.x) / view.z, 1.0 - 2.0 * (point.y - view.y) / view.w, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `
uniform sampler2D photo;
uniform vec4 crop;
uniform vec2 size;
uniform float radius, opacity, fringe;
varying vec2 local;
varying float pull;

void main() {
  vec2 corner = abs(local * size - size * 0.5) - (size * 0.5 - radius);
  float edge = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - radius;
  float inside = clamp(0.5 - edge / max(fwidth(edge), 0.0001), 0.0, 1.0);
  vec2 at = crop.xy + local * crop.zw;
  vec2 shift = vec2(pull * pull * fringe * crop.z, 0.0);
  vec3 color = vec3(
    texture2D(photo, at + shift).r,
    texture2D(photo, at).g,
    texture2D(photo, at - shift).b
  );
  float hidden = 0.35 * smoothstep(0.5, 0.62, pull) + 0.65 * smoothstep(0.62, 0.72, pull);
  float alpha = inside * opacity * (1.0 - hidden);
  gl_FragColor = vec4(color * alpha, alpha);
}`;

/** `object-fit: cover`처럼 카드 비율에 맞춰 자른 사진 영역(x, y, 가로, 세로) */
const getCrop = ({ image, anchor }: CarouselPhoto) => {
  const ratio = image.width / image.height / (CARD.width / CARD.height);
  if (ratio > 1) return new Vector4((1 - 1 / ratio) / 2, 0, 1 / ratio, 1);
  const rest = 1 - ratio;
  return new Vector4(0, { top: 0, center: rest / 2, bottom: rest }[anchor], 1, ratio);
};

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** 휘는 카드를 WebGL로 그림. WebGL을 쓸 수 없으면 예외 발생 */
export function createCardRenderer(canvas: HTMLCanvasElement, layout: StageLayout) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false });
  const scene = new Scene();
  // 위치는 정점 셰이더가 직접 계산하므로 카메라는 자리만 채움
  const camera = new OrthographicCamera();
  const geometry = new PlaneGeometry(1, 1, 64, 12);
  const view = {
    value: new Vector4(getFrameCenter(layout), CANVAS_AREA.top, 1, CANVAS_AREA.height),
  };
  const warp = { value: 1 };
  // 압축을 풀 때 화면이 멈추지 않게 메인 스레드 밖에서 처리
  const loader = new ImageBitmapLoader();
  loader.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  let isDisposed = false;
  let lastFrame: StripFrame | undefined;

  const textures = CAROUSEL_PHOTOS.map((): { value: Texture | null } => ({ value: null }));
  const cards = STILL_STRIP.cards.flatMap(({ photoIndex }) => {
    const photo = CAROUSEL_PHOTOS[photoIndex];
    const texture = textures[photoIndex];
    if (!photo || !texture) return [];
    const cardRect = { value: new Vector4(0, 0, CARD.width, CARD.height) };
    const opacity = { value: 0 };
    const material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        view,
        warp,
        photo: texture,
        cardRect,
        crop: { value: getCrop(photo) },
        size: { value: new Vector2(CARD.width, CARD.height) },
        radius: { value: CARD.radius },
        opacity,
        reach: { value: EFFECT[layout].reach },
        fringe: { value: EFFECT[layout].fringe },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return [{ mesh, texture, cardRect, opacity }];
  });

  const render = (frame: StripFrame) => {
    warp.value = frame.warp;
    frame.cards.forEach(({ left, top, opacity }, index) => {
      const card = cards[index];
      if (!card) return;
      card.mesh.visible = opacity > 0.002 && card.texture.value !== null;
      card.cardRect.value.set(left, top, CARD.width, CARD.height);
      card.opacity.value = opacity;
    });
    renderer.render(scene, camera);
    lastFrame = frame;
  };

  // 다른 앱에 다녀오는 등으로 GPU 연결이 끊겼다 돌아오면 캔버스가 비어 있음
  const redraw = () => {
    if (lastFrame) render(lastFrame);
  };
  canvas.addEventListener('webglcontextrestored', redraw);

  const upload = async (bitmap: ImageBitmap, texture: (typeof textures)[number]) => {
    await nextFrame();
    if (isDisposed) {
      bitmap.close();
      return;
    }
    const loaded = new Texture(bitmap);
    loaded.flipY = false;
    loaded.needsUpdate = true;
    renderer.initTexture(loaded);
    texture.value = loaded;
    redraw();
  };

  // 한 프레임에 여러 장을 올리면 끊기므로, 받는 것은 동시에 하고 GPU에는 도착한 순서대로 한 장씩 올림.
  // 셰이더도 카드를 처음 그리는 순간 끊기지 않도록 먼저 준비
  let uploads: Promise<unknown> = renderer.compileAsync(scene, camera);
  CAROUSEL_PHOTOS.forEach(({ image }, index) => {
    const texture = textures[index];
    if (!texture) return;
    loader.loadAsync(image.src).then(
      (bitmap) => {
        uploads = uploads.then(() => upload(bitmap, texture));
      },
      // 받지 못한 사진의 카드만 비움
      () => undefined,
    );
  });

  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(clientWidth, clientHeight, false);
    view.value.z = (clientWidth / 2) * (CANVAS_AREA.height / clientHeight);
    // 크기를 바꾸면 캔버스가 지워지므로 바로 다시 그림
    redraw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    draw(frame: StripFrame) {
      if (frame.key !== lastFrame?.key) render(frame);
    },
    dispose() {
      canvas.removeEventListener('webglcontextrestored', redraw);
      isDisposed = true;
      observer.disconnect();
      textures.forEach(({ value }) => {
        value?.dispose();
        // three.js가 닫지 않아 압축을 푼 사진이 메모리에 남음
        if (value?.image instanceof ImageBitmap) value.image.close();
      });
      cards.forEach(({ mesh }) => mesh.material.dispose());
      geometry.dispose();
      renderer.dispose();
    },
  };
}

export type CardRenderer = ReturnType<typeof createCardRenderer>;
