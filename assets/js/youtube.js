// YouTube video frames: thumbnail first, then the player is created and starts when the frame scrolls into view;
// pauses when it leaves. Sound: starts at VOLUME % (owner: 20–30 %). Browsers block autoplay WITH sound until the
// visitor has clicked / tapped / typed on the page, so when the sound start is blocked the video falls back to muted
// and its sound is turned on at the visitor's first click / tap / key press anywhere on the page.
import { h } from "./utils.js";

const VOLUME = 25;              // % — default volume of every video
const PLAY_ICON = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M30 18 L84 50 L30 82 Z" fill="#fff"/></svg>`;
const players = new Map();      // frame element → controller
const autoMuted = new Set();    // players WE muted because the browser blocked sound → unmuted on the first gesture
let apiPromise = null;

/** visitor already clicked / tapped / typed on this page → the browser allows sound */
const activated = () => navigator.userActivation?.hasBeenActive ?? false;

function unmuteAll() {
  autoMuted.forEach(p => { p.setVolume?.(VOLUME); p.unMute?.(); });
  autoMuted.clear();
}
["pointerdown", "keydown", "touchend"].forEach(t => document.addEventListener(t, unmuteAll, { capture: true, passive: true }));

/** start with sound; if the browser refuses (the player does not start), play muted and wait for a gesture */
function startWithSound(p, wanted) {
  p.setVolume(VOLUME);
  p.unMute();
  p.playVideo();
  if (!activated()) setTimeout(() => {
    const s = p.getPlayerState?.();                       // 1 = playing, 3 = buffering
    if (s === 1 || s === 3 || activated()) return;
    p.mute(); autoMuted.add(p);
    if (wanted()) p.playVideo();                          // still in view → play muted
  }, 1200);
}

function loadApi() {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = reject;
    document.head.append(s);
    setTimeout(() => reject(new Error("YouTube API timeout")), 10000);
  });
  return apiPromise;
}

const observer = "IntersectionObserver" in window
  ? new IntersectionObserver(entries => entries.forEach(e => {
      const p = players.get(e.target);
      if (!p) return;
      if (e.intersectionRatio >= 0.55) p.play(); else p.pause();
    }), { threshold: [0, 0.55] })
  : null;

/** createVideo() inside the cyan HUD frame (4 glowing corner brackets) used on every page */
export const framedVideo = video => h("div", { class: "hud-frame" }, createVideo(video),
  ["c1", "c2", "c3", "c4"].map(c => h("i", { class: c, "aria-hidden": "true" })));

/** video = { youtube: "id", orientation: "landscape" | "portrait" } */
export function createVideo(video = {}) {
  const id = video.youtube;
  const portrait = video.orientation === "portrait";
  const frame = h("div", { class: `video${portrait ? " portrait" : ""}` });
  if (!id) return frame;

  const slot = h("div", { class: "yt-slot" });
  const thumb = h("img", { src: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, alt: "", loading: "lazy" });
  const btn = h("button", { class: "video-play", type: "button", "aria-label": "Play video" });
  btn.innerHTML = PLAY_ICON;
  frame.append(slot, thumb, btn);

  let player = null, wantPlay = false, creating = false, started = false;
  /** first start sets the volume / sound; later ones just resume (keeps whatever the visitor set) */
  const start = p => { if (started) return p.playVideo(); started = true; startWithSound(p, () => wantPlay); };
  const ctrl = {
    play() {
      wantPlay = true;
      pauseOthers(frame);
      if (player?.playVideo) return start(player);
      if (creating) return;
      creating = true;
      loadApi().then(YT => {
        player = new YT.Player(slot, {
          videoId: id,
          playerVars: { autoplay: 0, playsinline: 1, rel: 0, modestbranding: 1, loop: 1, playlist: id },
          events: {
            onReady: e => { frame.classList.add("loaded"); if (wantPlay) start(e.target); },
          },
        });
      }).catch(() => {
        // API blocked → plain embed (still autoplays muted)
        slot.replaceWith(h("iframe", {
          src: `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&playsinline=1&rel=0&loop=1&playlist=${id}`,
          allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: true, title: "YouTube video",
        }));
        frame.classList.add("loaded");
      });
    },
    pause() {
      wantPlay = false;
      player?.pauseVideo?.();
    },
  };
  btn.addEventListener("click", () => ctrl.play());
  players.set(frame, ctrl);
  observer?.observe(frame);
  return frame;
}

function pauseOthers(current) {
  players.forEach((p, el) => { if (el !== current) p.pause(); });
}
