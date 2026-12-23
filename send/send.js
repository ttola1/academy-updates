// 카드뉴스 보내기 (공개 https 정적 페이지, 외부 스크립트·추적 없음)
// 학원 내부망 화면이 주소의 # 뒤에 { 세트 id, 제목, 파일, 해시, 학원 이름, 줄인 로고 }를 실어 이리로 넘긴다. # 뒤는 이 서버로 전송되지 않는다.
// 로고 없는 원본 카드를 같은 곳(cards/<id>/<file>)에서 받아 해시를 확인하고, 학원 프로그램과 같은 규칙(카드뉴스/로고자리.md)으로 로고·이름을 넣은 뒤
// [카카오톡으로 보내기] 한 번으로 휴대폰 공유 창(navigator.share files)을 연다.
"use strict";
(async () => {
  const $ = (id) => document.getElementById(id), st = $("st"), btn = $("send");
  const fail = (m) => { st.textContent = m; st.className = "err"; btn.disabled = true; btn.textContent = "보낼 수 없습니다"; };
  // ── # 값 읽기·검사 (읽은 뒤 주소에서 지워 방문 기록에 덜 남게) ──
  let j;
  try {
    const h = location.hash.slice(1);
    history.replaceState(null, "", location.pathname + location.search);
    if (!h.startsWith("v1.") || h.length > 120000) throw 0;
    const b = atob(h.slice(3).replace(/-/g, "+").replace(/_/g, "/"));
    j = JSON.parse(new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0))));
    const str = (v, max) => typeof v === "string" && v.length <= max;
    const ok = j && /^[a-z0-9][a-z0-9-]{2,63}$/.test(j.i) && str(j.t, 120) && Array.isArray(j.f) && Array.isArray(j.h) &&
      j.f.length >= 1 && j.f.length <= 12 && j.f.length === j.h.length &&
      j.f.every((f) => typeof f === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,60}\.(png|jpe?g)$/.test(f)) && j.h.every((x) => typeof x === "string" && /^[0-9a-f]{64}$/.test(x)) &&
      str(j.n, 60) && str(j.l, 40000) && (j.l === "" || /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(j.l)) && ["", "#20263B", "#FFFFFF"].includes(j.b);
    if (!ok) throw 0;
    j.n = j.n.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  } catch { return fail("주소가 올바르지 않습니다. 학원 PC의 [휴대폰으로 받기] QR을 다시 찍어 주세요."); }
  document.title = j.t + " · 카드뉴스 보내기"; $("ttl").textContent = j.t;   // 글자로만 넣음 (HTML 아님)
  const n = j.f.length;
  btn.textContent = `준비하는 중… 0 / ${n}`;

  // ── 학원 프로그램(app.html stampCard)과 같은 합성 규칙 ──
  const loadImg = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
  const font = new FontFace("CardKR", "url(noto-kr-800.woff2)", { weight: "800" });
  await font.load().then((f) => document.fonts.add(f)).catch(() => {});
  let L = null;
  if (j.l) try { const c = await loadImg(j.l); if (c.naturalWidth <= 168 && c.naturalHeight <= 52) L = { c, w: c.naturalWidth, h: c.naturalHeight, base: j.b || "#FFFFFF" }; } catch { L = null; }
  const name = j.n.split(/\s+/).filter(Boolean).join(" ");
  async function stamp(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const im = await loadImg(url), cv = document.createElement("canvas");
      cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      const g = cv.getContext("2d"); g.drawImage(im, 0, 0);
      const k = cv.width / 1080; g.scale(k, k);
      const px = g.getImageData(Math.round(80 * k), Math.round(76 * k), 1, 1).data, ink = px[0] === 22 && px[1] === 22 && px[2] === 22 ? "#FFFFFF" : "#161616";
      let x = 80;
      if (L) { g.fillStyle = L.base; g.beginPath(); g.roundRect(x, 42, L.w + 16, 68, 14); g.fill(); g.drawImage(L.c, x + 8, 76 - Math.floor(L.h / 2)); x += L.w + 30; }
      if (name) {
        let t = name, size = 40;
        const f = (s) => `800 ${s}px CardKR, "Noto Sans KR", "Malgun Gothic", sans-serif`;
        for (; size >= 18; size--) { g.font = f(size); if (g.measureText(t).width <= 680 - x) break; }
        if (size < 18) { size = 18; g.font = f(size); while (t && g.measureText(t + "…").width > 680 - x) t = t.slice(0, -1); t += "…"; }
        const m = g.measureText(t);
        g.fillStyle = ink; g.textBaseline = "alphabetic";
        g.fillText(t, x, 76 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      }
      return await new Promise((r) => cv.toBlob(r, "image/png"));
    } finally { URL.revokeObjectURL(url); }
  }
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const base = Array.from(j.t.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/\s+/g, " ").trim()).slice(0, 40).join("").trim() || "카드뉴스";

  // ── 미리 받아 합성 (누른 뒤 준비가 길면 공유 창이 막히므로) ──
  const files = [];
  try {
    for (let i = 0; i < n; i++) {
      const r = await fetch(`cards/${j.i}/${j.f[i]}`, { cache: "no-cache" });
      if (!r.ok) throw new Error("카드를 받지 못했습니다");
      const buf = await r.arrayBuffer();
      if (hex(await crypto.subtle.digest("SHA-256", buf)) !== j.h[i]) throw new Error("카드가 학원 프로그램의 것과 다릅니다");
      const out = await stamp(new Blob([buf], { type: /\.png$/.test(j.f[i]) ? "image/png" : "image/jpeg" }));
      files.push(new File([out], `${base}_${String(i + 1).padStart(2, "0")}.png`, { type: "image/png" }));
      const im = document.createElement("img"); im.alt = `${i + 1}번 카드`; im.src = URL.createObjectURL(out); $("pics").append(im);
      btn.textContent = `준비하는 중… ${i + 1} / ${n}`;
    }
  } catch (e) { return fail((e && e.message ? e.message : "카드를 받지 못했습니다") + ". 뒤로 가서 [압축파일로 받기]를 쓰세요."); }

  if (!navigator.canShare || !navigator.canShare({ files })) {
    btn.textContent = "이 브라우저는 사진 보내기를 지원하지 않습니다";
    st.textContent = "사진을 길게 눌러 저장하거나, 뒤로 가서 [압축파일로 받기]를 쓰세요. (갤럭시는 삼성 인터넷 11.1 이상·크롬, 아이폰은 iOS 15 이상에서 됩니다)";
    return;
  }
  btn.disabled = false; btn.textContent = `카카오톡으로 보내기 (${n}장)`; st.textContent = "";
  btn.addEventListener("click", async () => {
    try { await navigator.share({ files }); st.className = ""; st.textContent = "공유 창에서 고른 앱으로 넘겼습니다."; }
    catch (e) { if (e && e.name === "AbortError") return; st.className = "err"; st.textContent = "공유 창을 열지 못했습니다. 다시 눌러 주세요."; }
  });
})();
