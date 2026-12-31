"use strict";
const $ = (i) => document.getElementById(i),
  KEY = "blockworld-trip";
let S = { name: "", leave: "09:00", stops: [] },
  legs = null,
  map = null,
  marks = [],
  seq = 0,
  rseq = 0,
  sel = -1,
  hits = [];
const uid = () => Math.random().toString(36).slice(2);
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.stops)) {
      S = s;
      if (!S.date || S.date < today()) S.date = today();
    }
  } catch (e) {}
}
// bestie i'm too broke for another server so this stays in the browser
function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) {}
}
function toast(t, act, fn) {
  const o = $("toast");
  o.replaceChildren(t);
  if (act) {
    const b = document.createElement("button");
    b.textContent = act;
    b.onclick = () => {
      o.hidden = true;
      fn();
    };
    o.append(b);
  }
  o.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (o.hidden = true), act ? 9000 : 6000);
}
// finds places. cant spell either so no judgment.
const nice = (s) =>
  s
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .replace(/, ([A-Z][a-z]),/, (m, a) => ", " + a.toUpperCase() + ",");
// gets lat/lon out of a google maps link. yes i know regex. no i dont get out much.
function fromText(t) {
  let m =
    t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ||
    t.match(/[?&](?:q|query|destination|ll)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/) ||
    t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ||
    t.match(/^\s*(-?\d{1,2}\.\d+)[,\s]+(-?\d{1,3}\.\d+)\s*$/);
  if (!m) return null;
  const lat = +m[1],
    lon = +m[2];
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const n = t.match(/\/place\/([^/@]+)/);
  let name = "";
  try {
    name = n ? decodeURIComponent(n[1].replace(/\+/g, " ")) : "";
  } catch (e) {}
  return {
    name: name || lat.toFixed(5) + ", " + lon.toFixed(5),
    sub: lat.toFixed(5) + ", " + lon.toFixed(5),
    lat,
    lon,
  };
}
const ST = {
  Alabama: "AL",
  Alaska: "AK",
  Arizona: "AZ",
  Arkansas: "AR",
  California: "CA",
  Colorado: "CO",
  Connecticut: "CT",
  Delaware: "DE",
  "District of Columbia": "DC",
  Florida: "FL",
  Georgia: "GA",
  Hawaii: "HI",
  Idaho: "ID",
  Illinois: "IL",
  Indiana: "IN",
  Iowa: "IA",
  Kansas: "KS",
  Kentucky: "KY",
  Louisiana: "LA",
  Maine: "ME",
  Maryland: "MD",
  Massachusetts: "MA",
  Michigan: "MI",
  Minnesota: "MN",
  Mississippi: "MS",
  Missouri: "MO",
  Montana: "MT",
  Nebraska: "NE",
  Nevada: "NV",
  "New Hampshire": "NH",
  "New Jersey": "NJ",
  "New Mexico": "NM",
  "New York": "NY",
  "North Carolina": "NC",
  "North Dakota": "ND",
  Ohio: "OH",
  Oklahoma: "OK",
  Oregon: "OR",
  Pennsylvania: "PA",
  "Rhode Island": "RI",
  "South Carolina": "SC",
  "South Dakota": "SD",
  Tennessee: "TN",
  Texas: "TX",
  Utah: "UT",
  Vermont: "VT",
  Virginia: "VA",
  Washington: "WA",
  "West Virginia": "WV",
  Wisconsin: "WI",
  Wyoming: "WY",
};
function fromPhoton(f) {
  const p = f.properties,
    [lon, lat] = f.geometry.coordinates,
    st = [p.housenumber, p.street].filter(Boolean).join(" "),
    city = p.city || p.town || p.village || (p.type === "city" ? "" : p.county),
    state = ST[p.state] || p.state;
  const name = p.name || st || city || "Unnamed place",
    sub = [
      p.name && p.street ? st : "",
      city !== name ? city : "",
      state !== name ? state : "",
      p.countrycode && p.countrycode !== "US" ? p.country : "",
    ]
      .filter(Boolean)
      .join(", ");
  return { name, sub, lat, lon, hn: !!p.housenumber && !p.name };
}
async function photon(q) {
  const c = near();
  const u =
    "https://photon.komoot.io/api/?limit=7&lang=en&q=" +
    encodeURIComponent(q) +
    "&lat=" +
    c[1] +
    "&lon=" +
    c[0];
  const r = await fetch(u);
  if (!r.ok) throw Error(r.status);
  return (await r.json()).features.map(fromPhoton);
}
// jsonp it works. dont touch it.
function census(q) {
  return new Promise((ok) => {
    const n = "cb_" + uid(),
      s = document.createElement("script"),
      end = (v) => {
        clearTimeout(t);
        delete window[n];
        s.remove();
        ok(v);
      },
      t = setTimeout(() => {
        window[n] = () => {};
        s.remove();
        ok([]);
      }, 7000);
    window[n] = (d) =>
      end(
        ((d.result && d.result.addressMatches) || []).slice(0, 3).map((a) => {
          const x = nice(a.matchedAddress),
            i = x.indexOf(",");
          return { name: x.slice(0, i), sub: x.slice(i + 2), lat: a.coordinates.y, lon: a.coordinates.x };
        }),
      );
    s.onerror = () => end([]);
    s.src =
      "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=jsonp&callback=" +
      n +
      "&address=" +
      encodeURIComponent(q);
    document.head.append(s);
  });
}
const near = () => {
  const l = S.stops.at(-1);
  return l ? [l.lon, l.lat] : map ? map.getCenter().toArray() : [-76.6, 39.05];
};
async function search(q) {
  const me = ++seq,
    x = fromText(q);
  if (x) {
    show([x]);
    return;
  }
  if (/^https?:/.test(q)) {
    show(
      [],
      "No location in that link. Open it in your browser first, then paste the long address from the address bar.",
    );
    return;
  }
  if (q.length < 3) {
    hide();
    return;
  }
  const addr = /^\d+[\w-]*\s+\S+/.test(q);
  let fail = false;
  const a = photon(q).catch(() => {
      fail = true;
      return [];
    }),
    b = addr && q.length > 9 ? census(q) : Promise.resolve([]);
  a.then((r) => {
    if (me === seq && r.length) show(r);
  });
  const [p, c] = await Promise.all([a, b]);
  if (me !== seq) return;
  const all = [...c, ...p.filter((h) => !c.some((k) => Math.hypot(k.lat - h.lat, k.lon - h.lon) < 0.0005))];
  show(
    all,
    all.length
      ? ""
      : fail
        ? "No dice on search right now. Check your internet, or click the spot on the map."
        : "No luck. Try adding a city & state, or click the spot on the map.",
  );
}
function show(r, msg) {
  hits = r;
  sel = r.length ? 0 : -1;
  const u = $("res");
  u.replaceChildren();
  r.forEach((h, i) => {
    const l = document.createElement("li"),
      b = document.createElement("b"),
      s = document.createElement("span");
    l.id = "r" + i;
    l.setAttribute("role", "option");
    l.setAttribute("aria-selected", i === sel);
    b.textContent = h.name;
    s.textContent = h.sub;
    l.append(b, s);
    l.onmousedown = (e) => {
      e.preventDefault();
      pick(i);
    };
    u.append(l);
  });
  if (msg) {
    const l = document.createElement("li");
    l.className = "msg";
    l.textContent = msg;
    u.append(l);
  }
  u.hidden = !r.length && !msg;
  $("q").setAttribute("aria-expanded", !u.hidden);
  mark();
}
function mark() {
  [...$("res").children].forEach((l, i) => l.setAttribute("aria-selected", i === sel));
  const e = $("r" + sel);
  if (e) {
    $("q").setAttribute("aria-activedescendant", e.id);
    e.scrollIntoView({ block: "nearest" });
  } else $("q").removeAttribute("aria-activedescendant");
}
function hide() {
  seq++;
  hits = [];
  sel = -1;
  $("res").hidden = true;
  $("q").setAttribute("aria-expanded", false);
}
function pick(i) {
  const h = hits[i];
  if (!h) return;
  $("q").value = "";
  hide();
  add(h);
}
let deb;
$("q").oninput = (e) => {
  clearTimeout(deb);
  const v = e.target.value.trim();
  if (!v) {
    hide();
    return;
  }
  deb = setTimeout(() => search(v), fromText(v) ? 0 : 350);
};
$("q").onkeydown = (e) => {
  const n = hits.length;
  if (e.key === "ArrowDown" && n) {
    e.preventDefault();
    sel = (sel + 1) % n;
    mark();
  } else if (e.key === "ArrowUp" && n) {
    e.preventDefault();
    sel = (sel - 1 + n) % n;
    mark();
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (n) pick(sel);
    else {
      clearTimeout(deb);
      const v = e.target.value.trim();
      if (v) search(v);
    }
  } else if (e.key === "Escape") hide();
};
$("q").onblur = () =>
  setTimeout(() => {
    $("res").hidden = true;
  }, 120);
$("q").onfocus = () => {
  if (hits.length) $("res").hidden = false;
};
// stops n stuff.
const pinned = () => !!S.pin && S.stops.length > 1;
function add(h, atEnd) {
  const x = { id: uid(), name: h.name, sub: h.sub || "", lat: h.lat, lon: h.lon, pass: false, stay: 0 };
  if (pinned() && !atEnd) S.stops.splice(-1, 0, x);
  else S.stops.push(x);
  changed(true);
  const l = $("list");
  l.scrollTop = l.scrollHeight;
}
function move(a, b) {
  const n = S.stops.length,
    p = pinned();
  if (p) {
    if (a === n - 1) return;
    b = Math.min(b, n - 2);
  }
  if (b < 0 || b >= n || a === b) return;
  const [x] = S.stops.splice(a, 1);
  S.stops.splice(b, 0, x);
  changed();
}
function remove(i) {
  const was = S.pin,
    end = i === S.stops.length - 1;
  const [x] = S.stops.splice(i, 1);
  if (end || S.stops.length < 2) S.pin = false;
  changed();
  toast("Removed " + x.name + ".", "Undo", () => {
    S.stops.splice(i, 0, x);
    S.pin = was;
    changed();
  });
}
function setEnd(i) {
  const [x] = S.stops.splice(i, 1);
  S.stops.push(x);
  S.pin = true;
  changed();
  toast(x.name + " is your last stop now.");
}
function changed(fit) {
  store();
  legs = null;
  shape = null;
  draw();
  route(fit);
}
const mi = (m) => {
    const v = m / 1609.344;
    return (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString()) + " mi";
  },
  hm = (s) => {
    const m = Math.max(1, Math.round(s / 60));
    return m < 60 ? m + " min" : Math.floor(m / 60) + " hr" + (m % 60 ? " " + (m % 60) + " min" : "");
  };
let from = null;
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)),
  CS = [
    [185, 236, 108],
    [244, 205, 92],
    [255, 127, 97],
  ],
  tone = (t) => "rgb(" + (t < 0.5 ? mix(CS[0], CS[1], t * 2) : mix(CS[1], CS[2], t * 2 - 1)) + ")";
const done = () => Array.isArray(legs) && legs.length === S.stops.length - 1;
const sum = (k) => legs.reduce((a, b) => a + b[k], 0);
// green til 25 min, yellow at 2 hr, red at 3.5 hr. so is my mood.
const heat = (m) => tone(Math.min(1, Math.max(0, (m - 25) / 185)));
const real = (i) => i === 0 || i === S.stops.length - 1 || !S.stops[i].pass;
// mins driven before leg i. drive thrus dont count as a break. sorry bladder.
function ran(P, i) {
  let t = 0;
  while (i > 0 && !real(i)) {
    t += P[i].drive / 60;
    i--;
  }
  return t;
}
const grad = (a, b) => {
  const o = [];
  for (let k = 0; k <= 4; k++) o.push(heat(a + ((b - a) * k) / 4));
  return o;
};
const hue = (P, i) => (!P || !i ? tone(0) : heat(ran(P, i - 1) + P[i].drive / 60));
function paint(P) {
  if (!map || !map.getLayer("r1")) return;
  let g = ["interpolate", ["linear"], ["line-progress"], 0, tone(0), 1, tone(0)];
  if (P) {
    const D = sum("distance") || 1;
    g = ["interpolate", ["linear"], ["line-progress"]];
    let x = 0,
      last = -1;
    const put = (p, c) => {
      p = Math.max(p, last + 1e-6);
      last = p;
      g.push(p, c);
    };
    legs.forEach((l, i) => {
      const a = ran(P, i),
        c = grad(a, a + P[i + 1].drive / 60),
        w = l.distance / D;
      c.forEach((v, k) => put(x + (w * k) / 4, v));
      x += w;
    });
  }
  try {
    map.setPaintProperty("r1", "line-gradient", g);
  } catch (e) {}
}
const today = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
};
const start = () => new Date((S.date || today()) + "T" + (S.leave || "09:00"));
const tm = (d) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
  dy = (d) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const at = (d, ref) =>
  (d.toDateString() === ref.toDateString() ? "" : d.toLocaleDateString("en-US", { weekday: "short" }) + " ") +
  tm(d);
// even my phone's traffic estimate isn't accurate so this deffo isn't either
// [lat, lon, radius mi]
const CITY = [
  [38.9, -77.04, 26],
  [39.29, -76.61, 17],
  [38.97, -76.52, 7],
  [39.95, -75.16, 20],
  [39.74, -75.55, 8],
  [40.73, -74.0, 32],
  [40.44, -79.99, 13],
  [40.27, -76.88, 8],
  [40.6, -75.47, 8],
  [37.54, -77.44, 13],
  [36.9, -76.25, 18],
  [42.36, -71.06, 24],
  [41.76, -72.68, 10],
  [41.2, -73.1, 16],
  [41.82, -71.41, 10],
  [35.23, -80.84, 16],
  [35.82, -78.7, 15],
  [33.75, -84.39, 26],
  [28.54, -81.38, 18],
  [25.85, -80.24, 24],
  [27.95, -82.46, 16],
  [36.16, -86.78, 16],
  [39.96, -83.0, 12],
  [41.5, -81.69, 13],
  [39.1, -84.51, 13],
  [42.33, -83.05, 20],
  [41.88, -87.63, 30],
  [44.97, -93.26, 18],
  [38.63, -90.2, 16],
  [29.76, -95.37, 28],
  [32.85, -96.97, 28],
  [30.27, -97.74, 15],
  [39.74, -104.99, 18],
  [33.45, -112.07, 22],
  [34.05, -118.25, 38],
  [32.75, -117.15, 16],
  [37.6, -122.2, 30],
  [45.52, -122.68, 14],
  [47.61, -122.33, 24],
];
const near2 = (a, b, c, d) => Math.hypot((a - c) * 69, (b - d) * 69 * Math.cos((a * Math.PI) / 180));
// [hr, how bad 0-1]. wkday then wkend. source: trust me bro.
const WK = [
    [0, 0],
    [5, 0],
    [6.5, 0.8],
    [7.5, 1],
    [8.75, 1],
    [10, 0.35],
    [13.5, 0.4],
    [15.5, 1],
    [18, 1],
    [19.5, 0.3],
    [21, 0],
    [24, 0],
  ],
  WE = [
    [0, 0],
    [9, 0],
    [11.5, 0.4],
    [17, 0.4],
    [20, 0.1],
    [22, 0],
    [24, 0],
  ];
function busy(d) {
  const h = d.getHours() + d.getMinutes() / 60,
    c = d.getDay() % 6 ? WK : WE;
  for (let i = 1; i < c.length; i++)
    if (h <= c[i][0]) {
      const [a, x] = c[i - 1],
        [b, y] = c[i];
      return x + ((y - x) * (h - a)) / (b - a);
    }
  return 0;
}
function slow(lat, lon, d) {
  const m = S.traffic || "typ";
  if (m === "off") return 1;
  const c = CITY.some((x) => near2(lat, lon, x[0], x[1]) < x[2]);
  return 1 + busy(d) * (m === "bad" ? (c ? 1.1 : 0.25) : c ? 0.5 : 0.08) + (m === "bad" ? 0.05 : 0);
}
// does the trip 5 min at a time so rush hour hits where its supposed to.
let shape = null;
function plan() {
  if (!done()) return null;
  let t = start();
  const out = [],
    tot = sum("distance") || 1;
  let L = null,
    cum = null,
    len = 0;
  if (shape && shape.length > 1) {
    L = shape;
    cum = [0];
    for (let i = 1; i < L.length; i++) cum.push((len += near2(L[i - 1][1], L[i - 1][0], L[i][1], L[i][0])));
  }
  let k = 1,
    gone = 0;
  const pos = (f) => {
    if (!L || !len) return null;
    const x = f * len;
    while (k < L.length - 1 && cum[k] < x) k++;
    const q = (x - cum[k - 1]) / (cum[k] - cum[k - 1] || 1);
    return [L[k - 1][1] + (L[k][1] - L[k - 1][1]) * q, L[k - 1][0] + (L[k][0] - L[k - 1][0]) * q];
  };
  out.push({ arr: t, dep: t });
  legs.forEach((g, i) => {
    const n = Math.max(1, Math.ceil(g.duration / 300)),
      dt = g.duration / n,
      A = S.stops[i],
      B = S.stops[i + 1];
    let s = 0;
    for (let j = 0; j < n; j++) {
      const f = (j + 0.5) / n,
        p = pos((gone + g.distance * f) / tot) || [A.lat + (B.lat - A.lat) * f, A.lon + (B.lon - A.lon) * f];
      s += dt * slow(p[0], p[1], new Date(+t + s * 1e3));
    }
    s = Math.max(60, Math.round(s / 60) * 60);
    gone += g.distance;
    const arr = new Date(+t + s * 1e3);
    let dep = arr;
    if (i < legs.length - 1 && !B.pass && B.stay) {
      if (B.stay === "am") {
        dep = new Date(arr);
        dep.setHours(9, 0, 0, 0);
        if (dep <= arr || arr.getHours() >= 5)
          dep.setDate(dep.getDate() + (dep <= arr || arr.getHours() >= 5 ? 1 : 0));
      } else dep = new Date(+arr + B.stay * 6e4);
    }
    out.push({ arr, dep, drive: s, base: g.duration });
    t = dep;
  });
  return out;
}
const STAY = [0, 10, 15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 480, 600, 720],
  stxt = (v) => (v === "am" ? "Overnight" : v ? "Stay " + hm(v * 60) : "Add stay time");
function stayBox(s) {
  const e = document.createElement("select"),
    o = [...STAY];
  if (typeof s.stay === "number" && s.stay && !o.includes(s.stay)) {
    o.push(s.stay);
    o.sort((a, b) => a - b);
  }
  o.push("am");
  o.forEach((v) => {
    const x = document.createElement("option");
    x.value = v;
    x.textContent = v === 0 ? (s.stay ? "No stay time" : "Stay how long?") : stxt(v);
    e.append(x);
  });
  e.value = s.stay || 0;
  e.className = "stay" + (s.stay ? " on" : "");
  e.setAttribute("aria-label", "Time spent at " + s.name);
  e.onchange = () => {
    s.stay = e.value === "am" ? "am" : +e.value;
    store();
    draw();
  };
  return e;
}
function fill(id, parts) {
  const e = $(id);
  e.replaceChildren();
  parts.forEach(([v, u]) => {
    e.append(v);
    if (u) {
      const s = document.createElement("small");
      s.textContent = u;
      e.append(s);
    }
  });
}
function draw() {
  const L = $("list"),
    n = S.stops.length,
    P = plan(),
    ok = !!P,
    top = L.scrollTop;
  L.replaceChildren();
  if (document.activeElement !== $("name")) $("name").value = S.name;
  if (!n) {
    const d = document.createElement("li");
    d.className = "empty";
    d.innerHTML =
      '<svg class="ic" width="18" height="18" aria-hidden="true"><use href="#i-map-pin"/></svg><span>Where are you starting from? Search, click the map, or paste a Google Maps link.</span>';
    L.append(d);
  }
  S.stops.forEach((s, i) => {
    const mid = i > 0 && i < n - 1,
      ps = mid && s.pass,
      l = document.createElement("li");
    l.innerHTML =
      '<div class="stop" title="Drag to reorder"><div class="num"></div><div class="body"><input class="nm" maxlength="60"><div class="sub"></div></div><div class="eta"></div><button class="more" aria-haspopup="menu" aria-expanded="false"><svg width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="8" cy="3" r="1.5"/><circle cx="8" cy="8" r="1.5"/><circle cx="8" cy="13" r="1.5"/></svg></button></div>';
    const b = l.firstChild,
      nm = l.querySelector(".nm"),
      m = l.querySelector(".more");
    b.style.setProperty("--c", hue(P, i));
    b.classList.toggle("pass", ps);
    l.querySelector(".num").textContent = i + 1;
    nm.value = s.name;
    nm.title = "Click to rename";
    nm.setAttribute("aria-label", "Name of stop " + (i + 1));
    l.querySelector(".sub").textContent = ps ? "Just driving through" : s.sub;
    if (mid && !ps) l.querySelector(".body").append(stayBox(s));
    if (n > 1 && i === n - 1) {
      const p = document.createElement("button");
      p.className = "stay pinb" + (S.pin ? " on" : "");
      p.setAttribute("aria-pressed", !!S.pin);
      p.title = S.pin
        ? "New stops go before this one. Click to unpin."
        : "Keeps this last, so new stops go before it";
      p.innerHTML =
        '<svg class="ic" width="12" height="12" aria-hidden="true"><use href="#i-map-pin"/></svg>';
      p.append(S.pin ? "Last stop" : "Pin as last stop");
      p.onclick = () => {
        S.pin = !S.pin;
        store();
        draw();
      };
      l.querySelector(".body").append(p);
    }
    if (ok) {
      const e = l.querySelector(".eta"),
        x = (t) => {
          const d = document.createElement("div");
          d.textContent = t;
          e.append(d);
        },
        p = P[i],
        pr = i ? P[i - 1].dep : p.dep;
      x(at(p.arr, pr));
      if (+p.dep !== +p.arr) x("leave " + at(p.dep, p.arr));
    }
    m.setAttribute("aria-label", "Options for " + s.name);
    m.onclick = (e) => {
      e.stopPropagation();
      menu(m, i, mid);
    };
    nm.onchange = () => {
      s.name = nm.value.trim() || s.name;
      store();
      draw();
    };
    nm.onkeydown = (e) => {
      if (e.key === "Enter") nm.blur();
    };
    nm.onfocus = () => (b.draggable = false);
    nm.onblur = () => (b.draggable = !(S.pin && i === n - 1));
    const fx = S.pin && n > 1 && i === n - 1;
    if (fx) {
      b.classList.add("fixed");
      b.title = "Pinned as your last stop";
    }
    b.draggable = !fx;
    b.ondragstart = (e) => {
      from = i;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(i));
      setTimeout(() => b.classList.add("drag"));
    };
    b.ondragend = () => {
      from = null;
      draw();
    };
    b.ondragover = (e) => {
      if (from === null) return;
      e.preventDefault();
      if (from !== i) b.classList.add("over");
    };
    b.ondragleave = () => b.classList.remove("over");
    b.ondrop = (e) => {
      e.preventDefault();
      const f = from;
      from = null;
      if (f !== null) move(f, i);
    };
    L.append(l);
    if (i < n - 1) {
      const g = document.createElement("div");
      g.className = "leg";
      g.textContent = ok ? mi(legs[i].distance) + ", " + hm(P[i + 1].drive) : "";
      l.append(g);
    }
  });
  L.scrollTop = top;
  for (const [i, v] of [
    ["leave", S.leave || "09:00"],
    ["date", S.date || today()],
  ])
    if (document.activeElement !== $(i)) $(i).value = v;
  document
    .querySelectorAll(".segc button")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.t === (S.traffic || "typ")));
  const B = $("bar");
  B.replaceChildren();
  const hp = (s) => {
      const m = Math.max(1, Math.round(s / 60)),
        h = Math.floor(m / 60);
      return h
        ? m % 60
          ? [
              [h, "h"],
              [m % 60, "m"],
            ]
          : [[h, "hr"]]
        : [[m, "min"]];
    },
    seg = (w, cls, bg, a, b, tip) => {
      const x = document.createElement("div"),
        k = document.createElement("div"),
        p = document.createElement("p");
      x.className = "seg " + cls;
      x.style.flexGrow = w;
      k.className = "arw";
      if (bg) k.style.background = bg;
      k.textContent = a;
      p.textContent = b;
      x.title = tip;
      x.append(k, p);
      B.append(x);
    },
    sh = (s) => {
      const m = Math.max(1, Math.round(s / 60)),
        h = Math.floor(m / 60);
      return h ? h + "h" + (m % 60 ? " " + (m % 60) + "m" : "") : m + "m";
    };
  if (ok) {
    const E = P[n - 1].arr,
      t0 = P[0].dep,
      D = P.slice(1).reduce((a, p) => a + p.drive, 0),
      base = sum("duration"),
      R = (E - t0) / 1e3 - D,
      dm = sum("distance") / 1609.344,
      ST = [];
    for (let i = 1, t = 0, f = 0; i < n; i++) {
      t += P[i].drive;
      if (real(i)) {
        ST.push([f, i, t]);
        f = i;
        t = 0;
      }
    }
    const w = Math.max(...ST.map((x) => x[2]));
    const c = tm(E).split(" ");
    fill("arr", [[c[0], c[1]]]);
    $("arrd").textContent = dy(E) + (n > 1 ? ", " + S.stops[n - 1].name : "");
    fill("time", hp(D));
    R > 30 ? fill("rest", hp(R)) : ($("rest").textContent = "None");
    fill("dist", [[dm < 10 ? dm.toFixed(1) : Math.round(dm).toLocaleString(), "mi"]]);
    fill("long", hp(w));
    const ex = Math.round((D - base) / 60);
    $("tn").textContent =
      (S.traffic || "typ") === "off"
        ? "Zero traffic the whole way. (Sure.)"
        : ex > 0
          ? S.traffic === "bad"
            ? "Ouch. Adds about " + hm(ex * 60) + "."
            : "Adds about " + hm(ex * 60) + " for rush hour & busy areas."
          : "No extra time - you're missing rush hour.";
    let any = false;
    for (const [f, i, t] of ST) {
      const a = P[f],
        p = P[i];
      seg(
        Math.max(t, D * 0.05),
        "",
        "linear-gradient(90deg," + grad(0, t / 60).join(",") + ")",
        sh(t),
        S.stops[i].name,
        "Drive from " +
          S.stops[f].name +
          " to " +
          S.stops[i].name +
          ": " +
          hm(t) +
          ", " +
          at(a.dep, a.arr) +
          " to " +
          at(p.arr, a.dep),
      );
      const st = (p.dep - p.arr) / 1e3;
      if (st > 0) {
        any = true;
        seg(
          Math.min(Math.max(st, D * 0.05), D * 0.4),
          "halt",
          "",
          sh(st),
          "Break",
          "At " + S.stops[i].name + ": " + hm(st) + ", leave " + at(p.dep, p.arr),
        );
      }
    }
    $("kd").hidden = false;
    $("ks").hidden = !any;
    $("lh").textContent = "";
  } else {
    ["arr", "time", "rest", "dist", "long"].forEach(
      (i) => ($(i).textContent = legs === false && n > 1 ? "n/a" : "--"),
    );
    $("arrd").textContent =
      n < 2
        ? "Add a few stops to see when you get there"
        : legs === false
          ? "No luck getting drive times"
          : "Doing the math…";
    $("tn").textContent = "Adds time for rush hour near big cities.";
    $("ks").hidden = true;
    $("lh").textContent =
      n < 2 ? "Add 2 stops & your trip shows up here" : legs === false ? "You can still save your trip" : "";
    $("kd").hidden = true;
    seg(1, "none", "", "", "\u00a0", "");
  }
  const v = $("live");
  v.hidden = n < 2;
  if (n > 1) {
    const f = (s) => s.lat.toFixed(6) + "," + s.lon.toFixed(6),
      m = S.stops.slice(1, -1).slice(0, 9);
    v.href =
      "https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=" +
      f(S.stops[0]) +
      "&destination=" +
      f(S.stops[n - 1]) +
      (m.length ? "&waypoints=" + encodeURIComponent(m.map(f).join("|")) : "");
    v.textContent = "Check live traffic in Google Maps";
  }
  $("q").placeholder = pinned() ? "Add a stop on the way" : "Add an address, city or place";
  $("warn").textContent =
    n > 30 ? "That's over 30 stops & your Garmin may not take it. Try splitting it into 2 trips." : "";
  $("save").disabled = n < 2;
  $("auto").hidden = n < 3;
  $("round").hidden = n < 2 || same(S.stops[0], S.stops[n - 1]);
  $("new").disabled = !n && !S.name;
  pins(P);
  paint(P);
}
function closeMenu() {
  const m = $("menu");
  if (m.hidden) return;
  m.hidden = true;
  document
    .querySelectorAll(".more[aria-expanded=true]")
    .forEach((b) => b.setAttribute("aria-expanded", false));
}
function menu(btn, i, mid) {
  const M = $("menu"),
    was = btn.getAttribute("aria-expanded") === "true";
  closeMenu();
  if (was) return;
  M.replaceChildren();
  const s = S.stops[i];
  [
    ["Move up", i > 0 && !(pinned() && i === S.stops.length - 1), () => move(i, i - 1)],
    ["Move down", i < S.stops.length - (pinned() ? 2 : 1), () => move(i, i + 1)],
    [
      s.pass ? "Actually stop here" : "Just drive through",
      mid,
      () => {
        s.pass = !s.pass;
        store();
        draw();
      },
    ],
    ["Make this the last stop", i > 0 && i < S.stops.length - 1, () => setEnd(i)],
    ["Remove", true, () => remove(i), "rm"],
  ].forEach(([t, ok, fn, c]) => {
    if (!ok) return;
    const b = document.createElement("button");
    b.setAttribute("role", "menuitem");
    b.textContent = t;
    if (c) b.className = c;
    b.onclick = () => {
      closeMenu();
      fn();
    };
    M.append(b);
  });
  M.hidden = false;
  btn.setAttribute("aria-expanded", true);
  const r = btn.getBoundingClientRect();
  M.style.left = Math.max(8, r.right - 190) + "px";
  M.style.top = Math.min(r.bottom + 4, innerHeight - M.offsetHeight - 8) + "px";
  M.firstChild.focus({ preventScroll: true });
  M.onkeydown = (e) => {
    const k = [...M.children],
      x = k.indexOf(document.activeElement);
    if (e.key === "Escape") {
      closeMenu();
      btn.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      k[(x + (e.key === "ArrowDown" ? 1 : -1) + k.length) % k.length].focus();
    }
  };
}
document.addEventListener("click", (e) => {
  if (!$("menu").contains(e.target)) closeMenu();
});
$("list").addEventListener("scroll", closeMenu);
addEventListener("resize", closeMenu);
const same = (a, b) => Math.hypot(a.lat - b.lat, a.lon - b.lon) < 1e-5;
// auto arrange. theres math. im sorry.
// D[i][j] = secs from i to j. 0 is start, last is end. pls dont quiz me on this.
function best(D) {
  const N = D.length,
    m = N - 2;
  if (m < 1) return [];
  const e = N - 1,
    cost = (o) => {
      let c = 0,
        p = 0;
      for (const x of o) {
        c += D[p][x];
        p = x;
      }
      return c + D[p][e];
    };
  if (m <= 11) {
    const F = 1 << m,
      C = new Float64Array(F * m).fill(Infinity),
      B = new Int8Array(F * m).fill(-1);
    for (let i = 0; i < m; i++) C[(1 << i) * m + i] = D[0][i + 1];
    for (let S = 1; S < F; S++)
      for (let i = 0; i < m; i++) {
        const c = C[S * m + i];
        if (!((S >> i) & 1) || c === Infinity) continue;
        for (let j = 0; j < m; j++) {
          if ((S >> j) & 1) continue;
          const T = (S | (1 << j)) * m + j,
            v = c + D[i + 1][j + 1];
          if (v < C[T]) {
            C[T] = v;
            B[T] = i;
          }
        }
      }
    let S = F - 1,
      i = 0,
      b = Infinity;
    for (let k = 0; k < m; k++) {
      const v = C[S * m + k] + D[k + 1][e];
      if (v < b) {
        b = v;
        i = k;
      }
    }
    const o = [];
    while (i >= 0) {
      o.unshift(i + 1);
      const q = B[S * m + i];
      S ^= 1 << i;
      i = q;
    }
    return o;
  }
  // over 11 stops it just gets close enough. dont we all.
  let win = null,
    wc = Infinity;
  for (let f = 1; f <= m; f++) {
    let o = [f],
      left = new Set(Array.from({ length: m }, (_, i) => i + 1));
    left.delete(f);
    while (left.size) {
      const p = o.at(-1);
      let q = 0,
        v = Infinity;
      for (const x of left)
        if (D[p][x] < v) {
          v = D[p][x];
          q = x;
        }
      o.push(q);
      left.delete(q);
    }
    let c = cost(o),
      go = true;
    while (go) {
      go = false;
      for (let i = 0; i < m; i++)
        for (let j = 0; j < m; j++) {
          if (i === j) continue;
          const a = [...o],
            [x] = a.splice(i, 1);
          a.splice(j, 0, x);
          let v = cost(a);
          if (v < c - 0.5) {
            o = a;
            c = v;
            go = true;
          }
          if (j > i) {
            const z = [...o.slice(0, i), ...o.slice(i, j + 1).reverse(), ...o.slice(j + 1)];
            v = cost(z);
            if (v < c - 0.5) {
              o = z;
              c = v;
              go = true;
            }
          }
        }
    }
    if (c < wc) {
      wc = c;
      win = o;
    }
  }
  return win;
}
// no drive times? congrats ur a crow now.
async function table(P) {
  try {
    const q = await fetch(
        "https://router.project-osrm.org/table/v1/driving/" +
          P.map((s) => s.lon.toFixed(6) + "," + s.lat.toFixed(6)).join(";") +
          "?annotations=duration",
      ),
      j = await q.json();
    if (j.code !== "Ok" || j.durations.flat().some((v) => v === null)) throw 0;
    return [j.durations, true];
  } catch (e) {
    return [P.map((a) => P.map((b) => near2(a.lat, a.lon, b.lat, b.lon) * 80)), false];
  }
}
function closeArr() {
  $("arr2").hidden = true;
}
$("auto").onclick = (e) => {
  e.stopPropagation();
  closeMenu();
  const F = $("arr2");
  if (!F.hidden) {
    closeArr();
    return;
  }
  const n = S.stops.length,
    A = $("as"),
    E = $("ae"),
    op = (v, t) => {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = t;
      return o;
    };
  A.replaceChildren(...S.stops.map((s, i) => op(i, s.name)));
  E.replaceChildren(...S.stops.map((s, i) => op(i, s.name)), op("same", "Back to the start"));
  A.value = 0;
  E.value = n - 1;
  const sync = () => {
    for (const o of E.options) o.disabled = o.value === A.value;
    if (E.value === A.value || E.selectedIndex < 0)
      E.value = [...E.options].reverse().find((o) => !o.disabled && o.value !== "same").value;
  };
  A.onchange = sync;
  sync();
  F.hidden = false;
  const q = $("auto").getBoundingClientRect();
  F.style.left = Math.max(8, Math.min(q.left, innerWidth - 298)) + "px";
  F.style.top = Math.max(8, Math.min(q.bottom + 6, innerHeight - F.offsetHeight - 8)) + "px";
  A.focus({ preventScroll: true });
};
$("ax").onclick = () => {
  closeArr();
  $("auto").focus();
};
$("arr2").onkeydown = (e) => {
  if (e.key === "Escape") {
    closeArr();
    $("auto").focus();
  }
};
document.addEventListener("mousedown", (e) => {
  if (!$("arr2").contains(e.target) && !$("auto").contains(e.target)) closeArr();
});
$("arr2").onsubmit = async (e) => {
  e.preventDefault();
  const old = S.stops,
    op = S.pin,
    go = $("ago"),
    a = +$("as").value,
    v = $("ae").value,
    st = old[a],
    en = v === "same" ? { ...st, id: uid(), pass: false, stay: 0 } : old[+v],
    mid = old.filter((s) => s !== st && s !== en),
    P = [st, ...mid, en];
  go.disabled = true;
  go.textContent = "Doing the math…";
  const [D, real] = await table(P);
  go.disabled = false;
  go.textContent = "Arrange stops";
  closeArr();
  if (
    S.stops !== old ||
    old.some((s) => !S.stops.includes(s)) ||
    old.length !== mid.length + (v === "same" ? 1 : 2)
  )
    return;
  const o = best(D),
    L = [st, ...o.map((i) => mid[i - 1]), en],
    len = (x) => x.reduce((t, s, i) => (i ? t + D[P.indexOf(x[i - 1])][P.indexOf(s)] : 0), 0),
    moved = L.length !== old.length || L.some((s, i) => s !== old[i]);
  if (!moved) {
    if (!S.pin) {
      S.pin = true;
      store();
      draw();
    }
    toast("Already in the " + (real ? "fastest" : "shortest") + " order. Nice.");
    return;
  }
  const before = [...old],
    save = v !== "same" && st === old[0] && en === old.at(-1) ? len(old) - len(L) : 0;
  S.stops = L;
  S.pin = true;
  changed(true);
  toast(
    !real
      ? "No luck w/ drive times, so I went by distance."
      : save >= 60
        ? "Done! That saves about " + hm(save) + " of driving."
        : "Done! That's the fastest order.",
    "Undo",
    () => {
      S.stops = before;
      S.pin = op;
      changed(true);
    },
  );
};
// map stuff. mostly me picking colors for an hr.
const T = "https://tiles.openfreemap.org/",
  road = (id, k, c, z, a, b) => ({
    id,
    type: "line",
    source: "o",
    "source-layer": "transportation",
    minzoom: z,
    filter: ["match", ["get", "class"], k, true, false],
    layout: { "line-join": "round" },
    paint: { "line-color": c, "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], z, a, 16, b] },
  });
const STYLE = {
  version: 8,
  glyphs: T + "fonts/{fontstack}/{range}.pbf",
  sources: {
    o: { type: "vector", url: T + "planet" },
    h: {
      type: "raster-dem",
      encoding: "terrarium",
      tileSize: 256,
      maxzoom: 13,
      tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
      attribution: "Terrain: Mapzen",
    },
    s: {
      type: "raster",
      tileSize: 256,
      maxzoom: 16,
      tiles: [
        "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}",
      ],
      attribution: "Imagery: USGS",
    },
    r: { type: "geojson", lineMetrics: true, data: { type: "FeatureCollection", features: [] } },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#1c2523" } },
    {
      id: "lc",
      type: "fill",
      source: "o",
      "source-layer": "landcover",
      filter: ["==", ["get", "class"], "wood"],
      paint: { "fill-color": "#1f3027", "fill-antialias": false },
    },
    {
      id: "sat",
      type: "raster",
      source: "s",
      paint: { "raster-brightness-max": 0.74, "raster-saturation": -0.22, "raster-contrast": 0.12 },
    },
    {
      id: "hs",
      type: "hillshade",
      source: "h",
      paint: {
        "hillshade-exaggeration": 0.55,
        "hillshade-shadow-color": "#050807",
        "hillshade-highlight-color": "#6f8078",
        "hillshade-accent-color": "#0b100e",
      },
    },
    // just gonna paint over the holes. no mistakes only happy accidents.
    { id: "wa", type: "fill", source: "o", "source-layer": "water", paint: { "fill-color": "#0c1c24" } },
    {
      id: "st",
      type: "line",
      source: "o",
      "source-layer": "boundary",
      filter: ["all", ["==", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]],
      paint: { "line-color": "#ffffff55", "line-width": 1, "line-dasharray": [4, 3] },
    },
    road("mn", ["minor", "service"], "#ffffff40", 12, 0.5, 4),
    road("te", ["tertiary", "secondary"], "#ffffff50", 9, 0.5, 5),
    road("pr", ["primary", "trunk"], "#ffffff66", 6, 0.6, 7),
    road("mo", ["motorway"], "#ffffff99", 4, 0.8, 8),
    {
      id: "r2",
      type: "line",
      source: "r",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": "#070b0c", "line-width": 9, "line-opacity": 0.65, "line-blur": 2 },
    },
    {
      id: "r1",
      type: "line",
      source: "r",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-width": 4.5,
        "line-gradient": [
          "interpolate",
          ["linear"],
          ["line-progress"],
          0,
          "#b9ec6c",
          0.5,
          "#f4cd5c",
          1,
          "#ff7f61",
        ],
      },
    },
    {
      id: "rn",
      type: "symbol",
      source: "o",
      "source-layer": "transportation_name",
      minzoom: 13,
      layout: {
        "symbol-placement": "line",
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
      },
      paint: { "text-color": "#dfe6e3", "text-halo-color": "#0b1012", "text-halo-width": 1.4 },
    },
    {
      id: "pl",
      type: "symbol",
      source: "o",
      "source-layer": "place",
      filter: ["match", ["get", "class"], ["city", "town", "village"], true, false],
      layout: {
        "text-field": ["coalesce", ["get", "name:en"], ["get", "name"]],
        "text-font": ["Noto Sans Regular"],
        "text-size": ["match", ["get", "class"], "city", 13, "town", 11.5, 11],
        "symbol-sort-key": ["coalesce", ["get", "rank"], 99],
        "text-max-width": 8,
      },
      paint: { "text-color": "#e6ece9", "text-halo-color": "#0b1012cc", "text-halo-width": 1.4 },
    },
  ],
};
const pad = () => (innerWidth > 980 ? { left: 390, right: 330, top: 60, bottom: 200 } : 60);
function fit() {
  const p = S.stops.map((s) => [s.lon, s.lat]);
  if (!map || !p.length) return;
  const b = new maplibregl.LngLatBounds();
  p.forEach((x) => b.extend(x));
  map.fitBounds(b, { padding: pad(), maxZoom: 12, duration: 500 });
}
$("zi").onclick = () => map && map.zoomIn();
$("zo").onclick = () => map && map.zoomOut();
$("fit").onclick = fit;
function view(v) {
  try {
    if (v) localStorage.setItem(KEY + "-view", v);
    else v = localStorage.getItem(KEY + "-view") || "sat";
  } catch (e) {
    v = v || "sat";
  }
  $("sat").setAttribute("aria-pressed", v === "sat");
  $("ter").setAttribute("aria-pressed", v !== "sat");
  if (map && map.getLayer("sat")) {
    map.setLayoutProperty("sat", "visibility", v === "sat" ? "visible" : "none");
    map.setPaintProperty("hs", "hillshade-exaggeration", v === "sat" ? 0.25 : 0.6);
  }
}
$("sat").onclick = () => view("sat");
$("ter").onclick = () => view("ter");
$("leave").onchange = (e) => {
  S.leave = e.target.value || "09:00";
  store();
  draw();
};
$("date").onchange = (e) => {
  S.date = e.target.value || today();
  store();
  draw();
};
document.querySelectorAll(".segc button").forEach(
  (b) =>
    (b.onclick = () => {
      S.traffic = b.dataset.t;
      store();
      draw();
    }),
);
function noMap() {
  $("nomap").textContent = "No luck loading the map. You can still search for stops & save your trip.";
  $("nomap").hidden = false;
}
function initMap() {
  try {
    map = new maplibregl.Map({
      container: "map",
      style: STYLE,
      center: [-76.9, 39.6],
      zoom: 7.4,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { customAttribution: "Search: Photon, US Census. Drive times: OSRM" },
    });
    map.touchZoomRotate.disableRotation();
    map.on("load", () => {
      view();
      draw();
      route(true);
    });
    map.on("click", async (e) => {
      if (e.originalEvent.target.closest(".pin")) return;
      const { lng: lon, lat } = e.lngLat,
        h = { name: "Dropped pin", sub: lat.toFixed(5) + ", " + lon.toFixed(5), lat, lon },
        d = document.createElement("div"),
        t = document.createElement("div"),
        b = document.createElement("button");
      t.textContent = "Checking this spot…";
      t.style.marginBottom = "8px";
      b.className = "b";
      b.innerHTML =
        '<svg class="ic" width="14" height="14" aria-hidden="true"><use href="#i-map-pin"/></svg>Add stop here';
      d.append(t, b);
      const p = new maplibregl.Popup({ maxWidth: "280px" }).setLngLat(e.lngLat).setDOMContent(d).addTo(map);
      b.onclick = () => {
        p.remove();
        add(h);
      };
      try {
        const r = await fetch(`https://photon.komoot.io/reverse?lon=${lon}&lat=${lat}&lang=en`),
          f = (await r.json()).features[0];
        if (f) {
          const x = fromPhoton(f);
          h.name = "Near " + x.name;
          h.sub = x.sub;
        }
      } catch (_) {}
      t.textContent = h.name + (h.sub ? ", " + h.sub : "");
    });
  } catch (e) {
    map = null;
    noMap();
  }
}
function pins(P) {
  if (!map) return;
  marks.forEach((m) => m.remove());
  const n = S.stops.length;
  marks = S.stops.map((s, i) => {
    const e = document.createElement("div");
    e.style.setProperty("--c", hue(P, i));
    e.className = "pin" + (s.pass && i && i < n - 1 ? " p" : "");
    e.textContent = i + 1;
    e.title = s.name;
    const m = new maplibregl.Marker({ element: e, draggable: true }).setLngLat([s.lon, s.lat]).addTo(map);
    m.on("dragend", () => {
      const p = m.getLngLat();
      s.lat = p.lat;
      s.lon = p.lng;
      s.sub = "Moved to " + p.lat.toFixed(4) + ", " + p.lng.toFixed(4);
      changed();
    });
    return m;
  });
}
function line(c) {
  const s = map && map.getSource("r");
  if (s)
    s.setData({
      type: "FeatureCollection",
      features:
        c && c.length > 1
          ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: c } }]
          : [],
    });
}
async function route(zoom) {
  const me = ++rseq,
    p = S.stops.map((s) => [s.lon, s.lat]);
  line(p);
  if (zoom) fit();
  if (p.length < 2) {
    legs = null;
    draw();
    return;
  }
  try {
    const r = await fetch(
        "https://router.project-osrm.org/route/v1/driving/" +
          p.map((x) => x.map((v) => v.toFixed(6)).join(",")).join(";") +
          "?overview=simplified&geometries=geojson",
      ),
      j = await r.json();
    if (me !== rseq) return;
    if (j.code !== "Ok") throw 0;
    legs = j.routes[0].legs;
    shape = j.routes[0].geometry.coordinates;
    line(j.routes[0].geometry.coordinates);
  } catch (e) {
    if (me !== rseq) return;
    legs = false;
  }
  if (!$("list").contains(document.activeElement) || document.activeElement.tagName !== "INPUT")
    if (from === null) draw();
}
// gpx in/out. garmin is picky. same tho.
const X = (s) =>
  String(s)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/[<>&"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const title = () =>
  S.name.trim() ||
  (S.stops.length > 1 ? S.stops[0].name + " to " + S.stops.at(-1).name : "Trip").slice(0, 40);
// my gps doesn't care but my hubby does so i'm keeping it
function gpx() {
  const n = S.stops.length;
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:trp="http://www.garmin.com/xmlschemas/TripExtensions/v1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" creator="Road Trip Planner" version="1.1" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd http://www.garmin.com/xmlschemas/TripExtensions/v1 http://www.garmin.com/xmlschemas/TripExtensionsv1.xsd">\n  <metadata><time>' +
    new Date().toISOString().slice(0, 19) +
    "Z</time></metadata>\n  <rte>\n    <name>" +
    X(title()) +
    "</name>\n    <cmt>Leave " +
    (S.date || today()) +
    " " +
    (S.leave || "09:00") +
    (pinned() ? ", end pinned" : "") +
    "</cmt>\n    <extensions><trp:Trip><trp:TransportationMode>Automotive</trp:TransportationMode></trp:Trip></extensions>\n" +
    S.stops
      .map(
        (s, i) =>
          '    <rtept lat="' +
          s.lat.toFixed(6) +
          '" lon="' +
          s.lon.toFixed(6) +
          '">\n      <name>' +
          X(s.name) +
          "</name>\n" +
          (s.stay && !s.pass && i && i < n - 1
            ? "      <cmt>" +
              (s.stay === "am" ? "Stay overnight" : "Stay " + s.stay + " minutes") +
              "</cmt>\n"
            : "") +
          (s.sub ? "      <desc>" + X(s.sub) + "</desc>\n" : "") +
          "      <sym>Waypoint</sym>\n      <extensions>" +
          (s.pass && i && i < n - 1
            ? "<trp:ShapingPoint/>"
            : "<trp:ViaPoint><trp:CalculationMode>FasterTime</trp:CalculationMode><trp:ElevationMode>Standard</trp:ElevationMode></trp:ViaPoint>") +
          "</extensions>\n    </rtept>\n",
      )
      .join("") +
    "  </rte>\n</gpx>\n"
  );
}
$("save").onclick = async () => {
  const f =
      (title()
        .replace(/[^\p{L}\p{N} ._-]+/gu, " ")
        .replace(/\s+/g, " ")
        .trim() || "Trip") + ".gpx",
    blob = new Blob([gpx()], { type: "application/gpx+xml" });
  if (window.showSaveFilePicker) {
    try {
      const h = await showSaveFilePicker({
          suggestedName: f,
          types: [{ description: "GPS trip", accept: { "application/gpx+xml": [".gpx"] } }],
        }),
        w = await h.createWritable();
      await w.write(blob);
      await w.close();
      toast("Saved " + h.name + ". Drop it in the GPX folder on your GPS.");
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = f;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast("Downloaded " + f + ". Drop it in the GPX folder on your GPS.");
};
$("open").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  const d = new DOMParser().parseFromString(await f.text(), "text/xml"),
    t = (n) => [...d.getElementsByTagNameNS("*", n)],
    k = (p, n) => {
      const c = [...p.children].find((c) => c.localName === n);
      return c ? c.textContent.trim() : "";
    };
  let p = t("rte")[0] ? [...t("rte")[0].children].filter((c) => c.localName === "rtept") : t("wpt");
  const s = p
    .map((q) => ({
      id: uid(),
      name: k(q, "name") || "Stop",
      sub: k(q, "desc"),
      lat: parseFloat(q.getAttribute("lat")),
      lon: parseFloat(q.getAttribute("lon")),
      pass: q.getElementsByTagNameNS("*", "ShapingPoint").length > 0,
      stay: ((c) => (/^Stay overnight/.test(c) ? "am" : +(c.match(/^Stay (\d+) minutes/) || [0, 0])[1]))(
        k(q, "cmt"),
      ),
    }))
    .filter((s) => isFinite(s.lat) && isFinite(s.lon));
  if (!s.length) {
    toast("No stops in that file.");
    return;
  }
  const old = S;
  S = {
    name: t("rte")[0] ? k(t("rte")[0], "name") : f.name.replace(/\.gpx$/i, ""),
    leave: old.leave,
    date: old.date,
    traffic: old.traffic,
    stops: s,
  };
  const lv = t("rte")[0] && k(t("rte")[0], "cmt").match(/^Leave (\d{4}-\d\d-\d\d) (\d\d:\d\d)/);
  S.pin = !!t("rte")[0] && /end pinned$/.test(k(t("rte")[0], "cmt"));
  if (lv) {
    S.leave = lv[2];
    S.date = lv[1] < today() ? today() : lv[1];
  }
  changed(true);
  if (old.stops.length)
    toast("Opened " + S.name + ".", "Undo", () => {
      S = old;
      changed(true);
    });
};
$("round").onclick = () => {
  S.pin = true;
  add({ ...S.stops[0] }, true);
};
$("new").onclick = () => {
  const old = S;
  S = { name: "", leave: old.leave, date: old.date, traffic: old.traffic, stops: [] };
  changed();
  $("q").focus();
  if (old.stops.length)
    toast("Clean slate.", "Undo", () => {
      S = old;
      changed(true);
    });
};
$("name").oninput = (e) => {
  S.name = e.target.value;
  store();
  $("new").disabled = !S.stops.length && !S.name;
};
if (/^https?:$/.test(location.protocol)) {
  for (const [r, h] of [
    ["manifest", "manifest.webmanifest"],
    ["apple-touch-icon", "icon-192.png"],
  ]) {
    const l = document.createElement("link");
    l.rel = r;
    l.href = h;
    document.head.append(l);
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
load();
draw();
initMap();
if (!map) route();
