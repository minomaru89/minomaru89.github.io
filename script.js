const teamInput = document.getElementById("teamInput");
const tournamentInput = document.getElementById("tournamentInput");
const blockCountSelect = document.getElementById("blockCount");
const drawButton = document.getElementById("drawButton");
const clearButton = document.getElementById("clearButton");
const sampleButton = document.getElementById("sampleButton");
const copyAppLinkButton = document.getElementById("copyAppLinkButton");
const copyResultLinkButton = document.getElementById("copyResultLinkButton");
const teamCount = document.getElementById("teamCount");
const message = document.getElementById("message");
const resultSection = document.getElementById("resultSection");
const resultSummary = document.getElementById("resultSummary");
const resultTitle = document.getElementById("resultTitle");
const resultSubTitle = document.getElementById("resultSubTitle");
const amida = document.getElementById("amida");
const results = document.getElementById("results");

const sampleTeams = [
  "青空FC",
  "さくらSC",
  "中央クラブ",
  "東町チーム",
  "西町スターズ",
  "南風ユナイテッド",
  "北斗クラブ",
  "ひまわりFC",
  "レッドウィング",
  "ブルーオーシャン",
  "グリーンリーフ",
  "白山クラブ",
  "黒潮チーム",
  "金町FC",
  "銀河SC",
  "虹の丘クラブ"
];

const blockColors = [
  "#1769d2",
  "#198754",
  "#d96c06",
  "#7252c7",
  "#047b8c",
  "#c43b3b",
  "#5b6f08",
  "#a13d76"
];

const localOnlyHosts = ["localhost", "127.0.0.1", "::1"];
let currentResultShareUrl = "";

teamInput.addEventListener("input", updateTeamCount);
drawButton.addEventListener("click", drawBlocks);
clearButton.addEventListener("click", clearAll);
sampleButton.addEventListener("click", fillSample);
copyAppLinkButton.addEventListener("click", copyAppLink);
copyResultLinkButton.addEventListener("click", copyShareLink);

initializeApp();

async function initializeApp() {
  if (!(await loadSharedResult())) {
    updateTeamCount();
  }
}

function getTeams() {
  return teamInput.value
    .split(/\r?\n/)
    .map((team) => team.trim())
    .filter(Boolean);
}

function updateTeamCount() {
  const count = getTeams().length;
  teamCount.textContent = `${count}チーム`;
}

async function drawBlocks() {
  const teams = getTeams();
  const blockCount = Number(blockCountSelect.value);

  if (teams.length === 0) {
    showMessage("チーム名を入力してください。", true);
    hideResults();
    return;
  }

  if (teams.length < blockCount) {
    showMessage("チーム数より少ないブロック数を選んでください。", true);
    hideResults();
    return;
  }

  const seed = createSeed();
  const random = createSeededRandom(seed);
  const slots = createBlockSlots(teams.length, blockCount, random);
  const rungs = createAmidaRungs(teams.length, random);
  const payload = {
    version: 2,
    tournamentName: tournamentInput.value.trim(),
    teams,
    blockCount,
    seed,
    slots,
    rungs,
    createdAt: new Date().toISOString()
  };

  renderPayload(payload, {
    locked: false,
    shareUrl: await createShareUrl(payload)
  });
  if (createAppUrl()) {
    showMessage("抽選が完了しました。固定リンクをコピーして共有できます。", false);
  } else {
    showMessage("抽選は完了しました。スマホ配布用リンクは、GitHub Pagesなどの公開URLで開いたときに作れます。", true);
  }
}

function shuffle(items, random = Math.random) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(random() * (index + 1));
    [items[index], items[randomIndex]] = [items[randomIndex], items[index]];
  }

  return items;
}

function createBlockSlots(teamCount, blockCount, random = Math.random) {
  const slots = [];
  const baseSize = Math.floor(teamCount / blockCount);
  const extraCount = teamCount % blockCount;

  for (let blockIndex = 0; blockIndex < blockCount; blockIndex += 1) {
    const blockSize = baseSize + (blockIndex < extraCount ? 1 : 0);

    for (let seatNumber = 1; seatNumber <= blockSize; seatNumber += 1) {
      slots.push({
        blockIndex,
        blockName: `${getBlockLabel(blockIndex)}ブロック`,
        seatNumber
      });
    }
  }

  return shuffle(slots, random);
}

function createAmidaRungs(teamCount, random = Math.random) {
  const steps = Math.max(7, Math.min(18, Math.ceil(teamCount * 1.15)));
  const rungs = [];

  for (let step = 0; step < steps; step += 1) {
    const usedRows = new Set();

    for (let lane = 0; lane < teamCount - 1; lane += 1) {
      if (usedRows.has(lane) || usedRows.has(lane + 1)) {
        continue;
      }

      if (random() < 0.34) {
        rungs.push({ step, lane });
        usedRows.add(lane);
        usedRows.add(lane + 1);
      }
    }
  }

  return rungs;
}

function createSeed() {
  if (window.crypto && window.crypto.getRandomValues) {
    const values = new Uint32Array(1);
    window.crypto.getRandomValues(values);
    return values[0];
  }

  return Math.floor(Math.random() * 0xffffffff);
}

function createSeededRandom(seed) {
  let value = seed >>> 0;

  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function assignByAmida(teams, slots, rungs) {
  return teams.map((team, startLane) => {
    let lane = startLane;

    rungs.forEach((rung) => {
      if (rung.lane === lane) {
        lane += 1;
      } else if (rung.lane === lane - 1) {
        lane -= 1;
      }
    });

    return {
      team,
      startLane,
      endLane: lane,
      slot: slots[lane]
    };
  });
}

function buildBlocks(assignments, blockCount) {
  const blocks = Array.from({ length: blockCount }, () => []);

  assignments.forEach((assignment) => {
    blocks[assignment.slot.blockIndex].push({
      name: assignment.team,
      seatNumber: assignment.slot.seatNumber
    });
  });

  blocks.forEach((block) => {
    block.sort((first, second) => first.seatNumber - second.seatNumber);
  });

  return blocks;
}

function renderPayload(payload, options = {}) {
  const assignments = assignByAmida(payload.teams, payload.slots, payload.rungs);
  const blocks = buildBlocks(assignments, payload.blockCount);
  renderResults(blocks, payload.teams.length, payload.teams, payload.slots, payload.rungs, payload.tournamentName);
  setShareState(payload, options);
}

function renderResults(blocks, totalTeams, teams, slots, rungs, tournamentName = "") {
  renderAmida(teams, slots, rungs);
  results.innerHTML = "";
  renderResultTitle(tournamentName);
  resultSummary.textContent = `${totalTeams}チーム / ${blocks.length}ブロック`;

  blocks.forEach((blockTeams, index) => {
    const card = document.createElement("article");
    card.className = "block-card";
    card.style.setProperty("--block-color", blockColors[index % blockColors.length]);

    const blockName = `${getBlockLabel(index)}ブロック`;
    const title = document.createElement("div");
    title.className = "block-title";
    title.innerHTML = `<h3>${blockName}</h3><span>${blockTeams.length}チーム</span>`;

    const list = document.createElement("ol");
    list.className = "team-list";

    blockTeams.forEach((teamResult) => {
      const item = document.createElement("li");
      item.className = "team-item";

      const number = document.createElement("span");
      number.className = "team-number";
      number.textContent = String(teamResult.seatNumber);

      const name = document.createElement("span");
      name.className = "team-name";
      name.textContent = teamResult.name;

      item.append(number, name);
      list.appendChild(item);
    });

    card.append(title, list);
    results.appendChild(card);
  });

  resultSection.hidden = false;
  resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function setShareState(payload, options) {
  const shareUrl = options.shareUrl || createShareUrl(payload);

  if (options.locked) {
    currentResultShareUrl = "";
    copyResultLinkButton.hidden = true;
    document.body.classList.add("is-shared-result");
    document.querySelector(".controls").hidden = true;
  } else if (shareUrl) {
    currentResultShareUrl = shareUrl;
    copyResultLinkButton.hidden = false;
    copyResultLinkButton.disabled = false;
  } else {
    currentResultShareUrl = "";
    copyResultLinkButton.hidden = false;
    copyResultLinkButton.disabled = true;
  }
}

function renderResultTitle(tournamentName) {
  if (tournamentName) {
    resultTitle.textContent = tournamentName;
    resultSubTitle.hidden = false;
  } else {
    resultTitle.textContent = "あみだくじ抽選";
    resultSubTitle.hidden = true;
  }
}

function renderAmida(teams, slots, rungs) {
  amida.innerHTML = "";

  const laneGap = 58;
  const svgWidth = 520;
  const sidePadding = 14;
  const usableWidth = svgWidth - sidePadding * 2;
  const stepCount = Math.max(1, Math.max(...rungs.map((rung) => rung.step), 0) + 1);
  const height = Math.max(laneGap, teams.length * laneGap);

  const title = document.createElement("div");
  title.className = "amida-title";
  title.innerHTML = "<h3>あみだくじ</h3><span>線をたどるとブロックが決まります</span>";

  const board = document.createElement("div");
  board.className = "amida-board";
  board.style.setProperty("--lane-count", String(teams.length));
  board.style.setProperty("--lane-height", `${laneGap}px`);

  const starts = document.createElement("div");
  starts.className = "amida-starts";

  const goals = document.createElement("div");
  goals.className = "amida-goals";

  teams.forEach((team) => {
    const label = document.createElement("span");
    label.className = "amida-label";
    label.textContent = team;
    starts.appendChild(label);
  });

  slots.forEach((slot) => {
    const label = document.createElement("span");
    label.className = "amida-goal";
    label.style.setProperty("--goal-color", blockColors[slot.blockIndex % blockColors.length]);
    label.textContent = `${getBlockLabel(slot.blockIndex)}-${slot.seatNumber}`;
    goals.appendChild(label);
  });

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("amida-lines");
  svg.setAttribute("viewBox", `0 0 ${svgWidth} ${height}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "あみだくじの線");
  svg.style.height = `${height}px`;

  for (let lane = 0; lane < teams.length; lane += 1) {
    const y = getLaneY(lane, laneGap);
    const line = createSvgLine(sidePadding, y, svgWidth - sidePadding, y, "amida-base-line");
    svg.appendChild(line);
  }

  rungs.forEach((rung) => {
    const x = sidePadding + ((rung.step + 1) / (stepCount + 1)) * usableWidth;
    const y1 = getLaneY(rung.lane, laneGap);
    const y2 = getLaneY(rung.lane + 1, laneGap);
    const line = createSvgLine(x, y1, x, y2, "amida-rung-line");
    svg.appendChild(line);
  });

  board.append(starts, svg, goals);
  amida.append(title, board);
}

function createSvgLine(x1, y1, x2, y2, className) {
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
  line.setAttribute("x1", String(x1));
  line.setAttribute("y1", String(y1));
  line.setAttribute("x2", String(x2));
  line.setAttribute("y2", String(y2));
  line.setAttribute("class", className);
  return line;
}

function getLaneY(lane, laneGap) {
  return lane * laneGap + laneGap / 2;
}

function getBlockLabel(index) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  if (index < alphabet.length) {
    return alphabet[index];
  }

  return `第${index + 1}`;
}

function showMessage(text, isAlert) {
  message.textContent = text;
  message.classList.toggle("is-alert", isAlert);
}

function hideResults() {
  resultSection.hidden = true;
  amida.innerHTML = "";
  results.innerHTML = "";
  currentResultShareUrl = "";
  copyResultLinkButton.hidden = true;
  renderResultTitle("");
}

function clearAll() {
  tournamentInput.value = "";
  teamInput.value = "";
  clearResultHash();
  updateTeamCount();
  hideResults();
  showMessage("チーム名を入力して、抽選ボタンを押してください。", false);
  teamInput.focus();
}

function fillSample() {
  tournamentInput.value = "春季交流大会";
  teamInput.value = sampleTeams.join("\n");
  clearResultHash();
  blockCountSelect.value = "4";
  updateTeamCount();
  showMessage("16チームの例を入力しました。", false);
}

async function createShareUrl(payload) {
  const appUrl = createAppUrl();
  return appUrl ? `${appUrl}#r=${await encodePayload(toCompactPayload(payload))}` : "";
}

function createAppUrl() {
  if (location.protocol === "file:" || localOnlyHosts.includes(location.hostname)) {
    return "";
  }

  return `${location.origin}${location.pathname}`;
}

async function encodePayload(payload) {
  const json = JSON.stringify(payload);
  const base64Payload = `b.${encodeBase64Url(json)}`;
  const compressedPayload = await encodeCompressedPayload(json);

  if (compressedPayload && compressedPayload.length < base64Payload.length) {
    return compressedPayload;
  }

  return base64Payload;
}

async function decodePayload(encoded) {
  if (encoded.startsWith("g.")) {
    return JSON.parse(await decodeCompressedPayload(encoded.slice(2)));
  }

  if (encoded.startsWith("b.")) {
    return JSON.parse(decodeBase64Url(encoded.slice(2)));
  }

  return JSON.parse(decodeBase64Url(encoded));
}

async function encodeCompressedPayload(text) {
  if (!("CompressionStream" in window)) {
    return "";
  }

  try {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
    const buffer = await new Response(stream).arrayBuffer();
    return `g.${bytesToBase64Url(new Uint8Array(buffer))}`;
  } catch (error) {
    return "";
  }
}

async function decodeCompressedPayload(encoded) {
  if (!("DecompressionStream" in window)) {
    throw new Error("compressed links are not supported in this browser");
  }

  const bytes = base64UrlToBytes(encoded);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

function bytesToBase64Url(bytes) {
  let binary = "";

  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlToBytes(encoded) {
  const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";

  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeBase64Url(encoded) {
  const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function loadSharedResult() {
  const match = location.hash.match(/^#(?:result|r)=(.+)$/);

  if (!match) {
    return false;
  }

  try {
    const payload = normalizePayload(await decodePayload(match[1]));

    if (!isValidPayload(payload)) {
      throw new Error("invalid payload");
    }

    renderPayload(payload, {
      locked: true,
      shareUrl: location.href
    });
    return true;
  } catch (error) {
    clearResultHash();
    showMessage("共有リンクを読み込めませんでした。もう一度リンクを確認してください。", true);
    updateTeamCount();
    return false;
  }
}

function toCompactPayload(payload) {
  return [
    2,
    payload.tournamentName || "",
    payload.blockCount,
    payload.seed,
    payload.teams
  ];
}

function normalizePayload(payload) {
  if (Array.isArray(payload) && payload[0] === 2) {
    const tournamentName = String(payload[1] || "");
    const blockCount = Number(payload[2]);
    const seed = Number(payload[3]);
    const teams = Array.isArray(payload[4]) ? payload[4].map((team) => String(team)) : [];
    const random = createSeededRandom(seed);

    return {
      version: 2,
      tournamentName,
      teams,
      blockCount,
      seed,
      slots: createBlockSlots(teams.length, blockCount, random),
      rungs: createAmidaRungs(teams.length, random)
    };
  }

  return payload;
}

function isValidPayload(payload) {
  if (!payload || ![1, 2].includes(payload.version)) {
    return false;
  }

  if (!Array.isArray(payload.teams) || !Array.isArray(payload.slots) || !Array.isArray(payload.rungs)) {
    return false;
  }

  if (!Number.isInteger(payload.blockCount) || payload.blockCount < 2 || payload.blockCount > 8) {
    return false;
  }

  if (payload.teams.length === 0 || payload.teams.length !== payload.slots.length) {
    return false;
  }

  return payload.slots.every((slot) => (
    Number.isInteger(slot.blockIndex)
    && Number.isInteger(slot.seatNumber)
    && slot.blockIndex >= 0
    && slot.blockIndex < payload.blockCount
    && slot.seatNumber >= 1
  ));
}

async function copyShareLink() {
  if (!currentResultShareUrl) {
    return;
  }

  try {
    await navigator.clipboard.writeText(currentResultShareUrl);
    showMessage("固定結果リンクをコピーしました。", false);
  } catch (error) {
    showMessage(`固定結果リンク: ${currentResultShareUrl}`, false);
  }
}

async function copyAppLink() {
  const appUrl = createAppUrl();

  if (!appUrl) {
    showMessage("この画面はPC内の確認用URLです。GitHub Pagesなどで公開したURLを開いてからコピーしてください。", true);
    return;
  }

  try {
    await navigator.clipboard.writeText(appUrl);
    showMessage("抽選用リンクをコピーしました。スマホへ送って開けます。", false);
  } catch (error) {
    showMessage(`抽選用リンク: ${appUrl}`, false);
  }
}

function clearResultHash() {
  if (location.hash) {
    history.replaceState(null, "", `${location.origin}${location.pathname}`);
  }
}
