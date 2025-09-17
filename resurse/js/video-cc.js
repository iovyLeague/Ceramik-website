// Auto-enable the default track and provide a language picker for each .video-with-cc
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".video-with-cc").forEach(initVideoCC);
});

function initVideoCC(wrapper) {
  const video = wrapper.querySelector("video");
  const select = wrapper.querySelector(".cc-select");
  if (!video || !select) return;

  // Map <track> elements → TextTrack objects
  const trackEls = Array.from(video.querySelectorAll("track[kind='subtitles']"));
  const tracks = Array.from(video.textTracks); // live list of TextTrack

  // Build the dropdown options from <track> elements (labels/srclang are reliable there)
  trackEls.forEach((el, idx) => {
    const opt = document.createElement("option");
    opt.value = el.srclang || `track-${idx}`;
    opt.textContent = el.label || el.srclang || `Track ${idx + 1}`;
    select.appendChild(opt);
  });

  // Disable all tracks initially
  tracks.forEach(t => (t.mode = "disabled"));

  // Pick default language
  const preferred = wrapper.getAttribute("data-default-lang") || "ro";
  const defaultEl = trackEls.find(t => (t.default) || (t.srclang === preferred));
  const defaultLang = defaultEl ? (defaultEl.srclang || preferred) : "off";

  // Apply default
  setSubLang(video, defaultLang);
  select.value = defaultLang;

  // On change
  select.addEventListener("change", () => {
    setSubLang(video, select.value);
  });
}

function setSubLang(video, lang) {
  const trackEls = Array.from(video.querySelectorAll("track[kind='subtitles']"));
  const tracks = Array.from(video.textTracks);

  // Disable all
  tracks.forEach(t => (t.mode = "disabled"));

  if (lang === "off") return;

  // Enable the one matching language (by <track srclang>)
  const idx = trackEls.findIndex(el => el.srclang === lang);
  if (idx >= 0 && tracks[idx]) {
    // Firefox/Chromium: 'showing' displays captions
    tracks[idx].mode = "showing";
  }
}
