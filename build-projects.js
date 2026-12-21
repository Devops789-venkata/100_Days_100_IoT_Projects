#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const OUTPUT = path.join(ROOT, 'projects-data.json');
const THUMBNAILS = path.join(ROOT, 'assets', 'project-thumbnails');
const CLOUDFLARE_OUTPUT = path.join(ROOT, 'cloudflare');

const sampleFamilies = [
  { prefix: 'ESP32', subject: 'Adaptive Night Light', category: 'Smart Home', parts: ['ESP32 DevKit', 'LDR sensor', 'LED', '10kΩ resistor'] },
  { prefix: 'Arduino', subject: 'Ultrasonic Parking Assistant', category: 'Robotics', parts: ['Arduino Uno', 'HC-SR04 ultrasonic sensor', 'Buzzer', '16×2 LCD'] },
  { prefix: 'Raspberry Pi', subject: 'Edge Vision Counter', category: 'Edge AI', parts: ['Raspberry Pi 5', 'Camera module', 'Python', 'OpenCV'] },
  { prefix: 'ESP32', subject: 'Smart Irrigation Monitor', category: 'Agriculture', parts: ['ESP32', 'Capacitive soil sensor', 'Relay module', 'Mini water pump'] },
  { prefix: 'Arduino', subject: 'Machine Health Monitor', category: 'Industrial IoT', parts: ['Arduino Nano', 'Vibration sensor', 'DS18B20 sensor', 'OLED display'] },
  { prefix: 'ESP32', subject: 'Wearable Pulse Monitor', category: 'Health & Safety', parts: ['ESP32', 'MAX30102 pulse sensor', 'SSD1306 OLED', 'LiPo battery'] },
  { prefix: 'ESP32', subject: 'Wi-Fi Robot Rover', category: 'Robotics', parts: ['ESP32', 'TB6612FNG motor driver', 'DC gear motors', 'Ultrasonic sensor'] },
  { prefix: 'Raspberry Pi', subject: 'Greenhouse Climate Station', category: 'Agriculture', parts: ['Raspberry Pi Pico W', 'BME280 sensor', 'Light sensor', 'MQTT broker'] },
  { prefix: 'Arduino', subject: 'Connected Door Lock', category: 'Smart Home', parts: ['Arduino Nano 33 IoT', 'RFID reader', 'Servo motor', 'Buzzer'] },
  { prefix: 'ESP32', subject: 'Edge AI Sound Classifier', category: 'Edge AI', parts: ['ESP32-S3', 'I2S microphone', 'TensorFlow Lite Micro', 'Status LED'] },
  { prefix: 'ESP32', subject: 'Air Quality Alert Station', category: 'Health & Safety', parts: ['ESP32', 'MQ-135 sensor', 'DHT22 sensor', 'RGB LED'] },
  { prefix: 'Arduino', subject: 'Conveyor Object Sorter', category: 'Industrial IoT', parts: ['Arduino Mega', 'IR break-beam sensor', 'Servo motor', 'DC motor'] },
  { prefix: 'Raspberry Pi', subject: 'Smart Energy Dashboard', category: 'Smart Home', parts: ['Raspberry Pi 4', 'Current sensor', 'InfluxDB', 'Grafana'] },
  { prefix: 'ESP32', subject: 'Autonomous Line Follower', category: 'Robotics', parts: ['ESP32', 'QTR-8A reflectance array', 'TB6612FNG driver', 'Gear motors'] },
  { prefix: 'Arduino', subject: 'Precision Soil Station', category: 'Agriculture', parts: ['Arduino Uno', 'Soil moisture probe', 'BME280', 'SD card module'] },
  { prefix: 'Raspberry Pi', subject: 'Edge Defect Detector', category: 'Edge AI', parts: ['Raspberry Pi 5', 'Raspberry Pi AI Camera', 'Python', 'OpenCV'] },
  { prefix: 'ESP32', subject: 'Leak Detection Network', category: 'Health & Safety', parts: ['ESP32', 'Water leak sensor', 'Buzzer', 'Wi-Fi connection'] },
  { prefix: 'Arduino', subject: 'Cold-Chain Logger', category: 'Industrial IoT', parts: ['Arduino MKR WiFi 1010', 'DS18B20 probe', 'MicroSD card', 'RTC module'] },
  { prefix: 'Raspberry Pi', subject: 'Voice-Controlled Home Hub', category: 'Smart Home', parts: ['Raspberry Pi 4', 'USB microphone', 'Python', 'Relay board'] },
  { prefix: 'ESP32', subject: 'Robotic Arm Controller', category: 'Robotics', parts: ['ESP32', '4× servo motors', 'Analog joystick', '5V power supply'] },
];

const variations = [
  ['Live Dashboard', 'publishes live readings to a responsive dashboard'],
  ['Alert System', 'sends a clear alert when a configurable threshold is crossed'],
  ['Data Logger', 'stores timestamped measurements for later analysis'],
  ['Wireless Controller', 'offers browser-based controls over a local wireless link'],
  ['Predictive Monitor', 'tracks trends and highlights unusual operating conditions'],
];

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function titleFromFolder(folder) {
  return folder
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function markdownTitle(markdown, folder) {
  const match = markdown.match(/^#\s+(.+?)\s*#*\s*$/m);
  return match ? match[1].replace(/\*\*/g, '').trim() : titleFromFolder(folder);
}

function markdownSummary(markdown, title) {
  const withoutTitle = markdown.replace(/^#\s+.+$/m, '');
  const paragraphs = withoutTitle.split(/\r?\n\s*\r?\n/);
  for (const paragraph of paragraphs) {
    const text = paragraph
      .split(/\r?\n/)
      .filter((line) => !/^\s*(#|!?\[|---|<\/?\w)/.test(line.trim()))
      .join(' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*`_>#]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (text && text.toLowerCase() !== title.toLowerCase()) {
      return text.length > 230 ? `${text.slice(0, 227).trimEnd()}...` : text;
    }
  }
  return `${titleFromFolder(title)} project and build notes.`;
}

function extractComponents(markdown) {
  const lines = markdown.split(/\r?\n/);
  let collecting = false;
  const parts = [];
  for (const line of lines) {
    if (/^#{1,4}\s/.test(line)) {
      collecting = /component|hardware|bill of materials|bom|parts required|materials|equipment|tech stack/i.test(line);
      continue;
    }
    if (!collecting) continue;
    const bullet = line.match(/^\s*[-*+]\s+(.+)/);
    const table = line.match(/^\s*\|\s*([^|]+)/);
    const item = bullet ? bullet[1] : table && !/^\s*\|?\s*:?-{2,}/.test(line) ? table[1] : null;
    if (item && !/component|quantity|description/i.test(item)) {
      const clean = item
        .replace(/\*\*/g, '')
        .replace(/`/g, '')
        .replace(/\s*\|\s*.*/, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (clean && !parts.includes(clean)) parts.push(clean);
    }
  }
  if (!parts.length) {
    const knownParts = [
      [/\bESP32(?:-[A-Z0-9]+)?\b/i, 'ESP32'],
      [/\bESP8266\b/i, 'ESP8266'],
      [/\bRaspberry Pi Pico(?:\s+2\s*W|\s+W)?\b/i, 'Raspberry Pi Pico'],
      [/\bRaspberry Pi(?:\s+[45])?\b/i, 'Raspberry Pi'],
      [/\bArduino\s+(?:Uno|Nano|Mega|Leonardo|MKR)\b/i, 'Arduino board'],
      [/\bHC-SR04\b/i, 'HC-SR04 ultrasonic sensor'],
      [/\bDHT(?:11|22)\b/i, 'DHT temperature sensor'],
      [/\bLDR\b|light dependent resistor/i, 'LDR light sensor'],
      [/\bOLED\b|SSD1306/i, 'OLED display'],
      [/\bMQTT\b/i, 'MQTT'],
      [/\brelay\b/i, 'Relay module'],
      [/\bservo\b/i, 'Servo motor'],
      [/\bGPS\b|NEO-6M/i, 'GPS module'],
      [/\bRFID\b/i, 'RFID reader'],
      [/\bPIR\b/i, 'PIR motion sensor'],
    ];
    for (const [pattern, label] of knownParts) {
      if (pattern.test(markdown) && !parts.includes(label)) parts.push(label);
    }
  }
  return parts.slice(0, 12);
}

function categoryFor(title, markdown) {
  const text = `${title} ${markdown.slice(0, 1800)}`.toLowerCase();
  const explicit = markdown.match(/^#{1,4}\s*(?:category|project category)\s*\n+\s*([^\r\n]+)/im);
  if (explicit) {
    const label = explicit[1].replace(/[*`]/g, '').trim();
    const category = ['Smart Home', 'Robotics', 'Edge AI', 'Agriculture', 'Industrial IoT', 'Health & Safety']
      .find((item) => item.toLowerCase() === label.toLowerCase());
    if (category) return category;
  }
  if (/edge ai|machine learning|tensorflow|vision|anomaly detection|ai-powered/.test(text)) return 'Edge AI';
  if (/health|safety|pulse|gas|flame|security|motion detector|parking|air quality/.test(text)) return 'Health & Safety';
  if (/industrial|metering|conveyor|modbus|machine health|factory/.test(text)) return 'Industrial IoT';
  if (/robot|rover|motor|servo|stepper|gesture|joystick/.test(text)) return 'Robotics';
  if (/irrigat|agricultur|greenhouse|\bsoil\b|\bcrops?\b|\bfarm\b|\bplant(?:ing)?\b|rain detection/.test(text)) return 'Agriculture';
  if (/home|smart|light|relay|door|fan|appliance|automation/.test(text)) return 'Smart Home';
  return 'Industrial IoT';
}

function difficultyFor(markdown) {
  const explicit = markdown.match(/(?:difficulty|level)\s*[:|*-]+\s*(beginner|easy|intermediate|advanced|expert)/i);
  if (explicit) return /beginner|easy/i.test(explicit[1]) ? 'Beginner' : explicit[1][0].toUpperCase() + explicit[1].slice(1).toLowerCase();
  const text = markdown.slice(0, 1200).toLowerCase();
  if (/beginner|easy|getting started/.test(text)) return 'Beginner';
  if (/advanced|machine learning|edge ai|autonomous/.test(text)) return 'Advanced';
  return 'Intermediate';
}

function imagePathFor(folderPath, folder, slug) {
  for (const filename of fs.readdirSync(folderPath)) {
    if (/^image\.(?:jpg|png)$/i.test(filename) && fs.statSync(path.join(folderPath, filename)).isFile()) {
      return `${folder}/${filename}`;
    }
  }

  const candidates = [];
  function collectImages(directory, depth) {
    if (depth > 4) return;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!['.git', 'node_modules', '.venv', '__pycache__'].includes(entry.name)) {
          collectImages(path.join(directory, entry.name), depth + 1);
        }
      } else if (/\.(?:png|jpe?g|webp|svg)$/i.test(entry.name)) {
        const relative = path.relative(folderPath, path.join(directory, entry.name)).split(path.sep).join('/');
        const normalized = relative.toLowerCase();
        let score = 0;
        if (/circuit|schematic|wiring|diagram/.test(normalized)) score += 100;
        if (/demo|prototype|photo|project|device/.test(normalized)) score += 35;
        if (/dashboard/.test(normalized) && /ui|image/.test(normalized)) score += 25;
        if (/flows?/.test(normalized)) score -= 60;
        if (/\/output\//.test(`/${normalized}/`)) score -= 25;
        candidates.push({ relative, score });
      }
    }
  }
  collectImages(folderPath, 0);
  candidates.sort((a, b) => b.score - a.score || a.relative.localeCompare(b.relative));
  if (candidates.length) return `${folder}/${candidates[0].relative}`;
  return `assets/project-thumbnails/${slug}.svg`;
}

function thumbnailArtwork(project, hue) {
  const text = `${project.title} ${(project.components || []).join(' ')}`.toLowerCase();
  const accent = `hsl(${hue} 78% 65%)`;
  if (/parking/.test(text)) return `<g stroke="${accent}" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M555 292l25-74q8-22 31-22h103q21 0 30 22l25 74v58H555z"/><path d="M580 267h164M591 292h20m102 0h20"/><circle cx="595" cy="346" r="18" fill="#102126"/><circle cx="729" cy="346" r="18" fill="#102126"/><path d="M669 155v-40m-30 20q30-30 60 0m-78-18q48-48 96 0"/></g><text x="585" y="185" fill="#d9e7e2" font-family="Arial,sans-serif" font-size="18">PARKING SENSOR</text>`;
  if (/neopixel|pixel|led strip/.test(text)) return `<rect x="540" y="185" width="270" height="70" rx="18" fill="#102126" stroke="${accent}" stroke-width="5"/><g stroke="#0a1519" stroke-width="4"><rect x="558" y="200" width="38" height="40" rx="8" fill="#ff5c72"/><rect x="607" y="200" width="38" height="40" rx="8" fill="#ffb454"/><rect x="656" y="200" width="38" height="40" rx="8" fill="#d8f56a"/><rect x="705" y="200" width="38" height="40" rx="8" fill="#70e0c0"/><rect x="754" y="200" width="38" height="40" rx="8" fill="#7ca8ff"/></g><path d="M585 305h180m-28-27 28 27-28 27" fill="none" stroke="#70e0c0" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><rect x="620" y="360" width="100" height="56" rx="12" fill="#14282e" stroke="${accent}" stroke-width="4"/><text x="648" y="396" fill="#d8f56a" font-family="Arial,sans-serif" font-size="16">DATA</text>`;
  if (/home automation|smart home/.test(text)) return `<g stroke="${accent}" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M535 255l140-112 140 112v140H535z"/><path d="M640 395V292h70v103"/><rect x="565" y="273" width="48" height="46" rx="5" fill="#17323a"/><rect x="737" y="273" width="48" height="46" rx="5" fill="#17323a"/><path d="M579 296h20m162 0h20"/><path d="M565 210q110-90 220 0"/></g><circle cx="590" cy="296" r="7" fill="#d8f56a"/><circle cx="762" cy="296" r="7" fill="#d8f56a"/>`;
  if (/mqtt|cloud|adafruit/.test(text)) return `<path d="M580 327c-34 0-58-22-58-51 0-27 20-48 48-51 10-41 47-68 89-62 34 5 58 31 64 63 35-2 63 20 63 51 0 29-24 50-57 50z" fill="#102126" stroke="${accent}" stroke-width="7"/><g fill="none" stroke="#70e0c0" stroke-width="7" stroke-linecap="round"><path d="M630 287q45-46 90 0m-70 18q25-26 50 0"/><circle cx="675" cy="321" r="5" fill="#d8f56a" stroke="none"/></g><path d="M540 382h270M565 382v23m220-23v23" stroke="#43636a" stroke-width="6"/><circle cx="567" cy="431" r="11" fill="#70e0c0"/><circle cx="786" cy="431" r="11" fill="${accent}"/><text x="624" y="430" fill="#c6d6d3" font-family="Arial,sans-serif" font-size="18">PUBLISH · SUBSCRIBE</text>`;
  if (/eeprom|memory|storage/.test(text)) return `<g fill="#102126" stroke="${accent}" stroke-width="5"><rect x="555" y="145" width="240" height="220" rx="18"/><rect x="610" y="198" width="130" height="115" rx="12" fill="#0a1519"/><path d="M580 125v20m38-20v20m38-20v20m38-20v20m38-20v20m38-20v20m38-20v20M580 365v20m38-20v20m38-20v20m38-20v20m38-20v20m38-20v20m38-20v20"/></g><g fill="none" stroke="#70e0c0" stroke-width="7" stroke-linecap="round"><path d="M640 227h70m-70 27h70m-70 27h45"/></g><text x="617" y="410" fill="#c6d6d3" font-family="Arial,sans-serif" font-size="17">NON-VOLATILE MEMORY</text>`;
  if (/bluetooth|\bble\b/.test(text)) return `<g fill="none" stroke="${accent}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"><path d="M675 130v270l92-76-92-59 92-59-92-76M575 206l194 118M575 324l194-118"/></g><circle cx="575" cy="206" r="12" fill="#70e0c0"/><circle cx="575" cy="324" r="12" fill="#70e0c0"/><circle cx="769" cy="206" r="12" fill="#70e0c0"/><circle cx="769" cy="324" r="12" fill="#70e0c0"/>`;
  if (/hotspot|wi-?fi|wireless/.test(text)) return `<g fill="none" stroke="${accent}" stroke-width="9" stroke-linecap="round"><path d="M565 215q110-106 220 0M600 250q75-72 150 0M638 284q37-37 74 0"/><circle cx="675" cy="322" r="9" fill="#d8f56a" stroke="none"/><rect x="575" y="345" width="200" height="44" rx="15" fill="#12252b" stroke="#45636a" stroke-width="4"/><circle cx="615" cy="367" r="5" fill="#70e0c0" stroke="none"/><circle cx="640" cy="367" r="5" fill="#70e0c0" stroke="none"/></g>`;
  if (/joke|fetcher/.test(text)) return `<rect x="535" y="145" width="280" height="205" rx="16" fill="#102126" stroke="${accent}" stroke-width="5"/><path d="M535 190h280" stroke="#345158" stroke-width="4"/><circle cx="560" cy="168" r="6" fill="#ff7777"/><circle cx="581" cy="168" r="6" fill="#eacb68"/><circle cx="602" cy="168" r="6" fill="#70e0c0"/><path d="M580 233h120m-120 31h175m-175 31h94" stroke="#70e0c0" stroke-width="8" stroke-linecap="round"/><path d="M665 350v31l38-31" fill="#102126" stroke="${accent}" stroke-width="5"/><text x="626" y="440" fill="#d9e7e2" font-family="Arial,sans-serif" font-size="20">GET / A LITTLE LAUGH</text>`;
  if (/flask|server|dashboard|web/.test(text)) return `<rect x="530" y="145" width="290" height="215" rx="14" fill="#102126" stroke="${accent}" stroke-width="5"/><path d="M530 190h290" stroke="#345158" stroke-width="4"/><circle cx="554" cy="167" r="6" fill="#ff7777"/><circle cx="576" cy="167" r="6" fill="#eacb68"/><rect x="560" y="220" width="90" height="105" rx="8" fill="#172a30" stroke="#38545b" stroke-width="3"/><circle cx="605" cy="257" r="19" fill="#70e0c0"/><path d="M579 296h52m-52 15h36" stroke="#90aaa9" stroke-width="5" stroke-linecap="round"/><path d="M690 230h88m-88 30h68m-68 30h80" stroke="${accent}" stroke-width="8" stroke-linecap="round"/><path d="M650 360v38m-45 0h90" stroke="#547278" stroke-width="6" stroke-linecap="round"/>`;
  if (/ai|anomaly|machine learning|claw/.test(text)) return `<g stroke="${accent}" stroke-width="4" fill="none"><path d="M580 190l74 52m-74 0 74-52m0 52 72-52m-72 52 72 52m-144-52 72 52m72-52 72 52"/><circle cx="580" cy="190" r="13" fill="#132a30"/><circle cx="580" cy="242" r="13" fill="#132a30"/><circle cx="580" cy="294" r="13" fill="#132a30"/><circle cx="654" cy="242" r="18" fill="#17343a"/><circle cx="726" cy="190" r="13" fill="#132a30"/><circle cx="726" cy="242" r="13" fill="#132a30"/><circle cx="726" cy="294" r="13" fill="#132a30"/></g><text x="600" y="370" fill="#d8f56a" font-family="Arial,sans-serif" font-size="18">EDGE INFERENCE</text>`;
  if (/clock|time|ntp/.test(text)) return `<circle cx="675" cy="255" r="110" fill="#102126" stroke="${accent}" stroke-width="8"/><circle cx="675" cy="255" r="7" fill="#d8f56a"/><path d="M675 174v81l62 38" stroke="#70e0c0" stroke-width="10" stroke-linecap="round"/><g stroke="#66858a" stroke-width="5"><path d="M675 158v17m0 160v17m-110-97h17m186 0h17"/></g><path d="M560 400q115-68 230 0" fill="none" stroke="${accent}" stroke-width="5" stroke-dasharray="9 12"/><text x="610" y="425" fill="#d9e7e2" font-family="Arial,sans-serif" font-size="18">NETWORK TIME SYNC</text>`;
  if (/ota|firmware|update/.test(text)) return `<rect x="595" y="245" width="160" height="130" rx="18" fill="#102126" stroke="${accent}" stroke-width="6"/><path d="M630 245v-30a45 45 0 0 1 90 0v30" fill="none" stroke="#70e0c0" stroke-width="8"/><path d="M675 90v95m-38-38 38 38 38-38" fill="none" stroke="${accent}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M640 305h70m-70 28h45" stroke="#a9c1bd" stroke-width="8" stroke-linecap="round"/><text x="606" y="425" fill="#d9e7e2" font-family="Arial,sans-serif" font-size="18">SECURE FIRMWARE UPDATE</text>`;
  if (/async|asynchronous/.test(text)) return `<g fill="none" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"><path d="M585 215a105 105 0 0 1 180-45l22 24m0-45v45h-45" stroke="${accent}"/><path d="M765 295a105 105 0 0 1-180 45l-22-24m0 45v-45h45" stroke="#70e0c0"/></g><rect x="635" y="225" width="80" height="68" rx="12" fill="#102126" stroke="#526f75" stroke-width="4"/><path d="M655 248h40m-40 18h25" stroke="#d8f56a" stroke-width="5" stroke-linecap="round"/>`;
  return `<g fill="none" stroke="${accent}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><rect x="565" y="170" width="220" height="175" rx="24" fill="#102126"/><path d="M675 135v35m-45 175v38m-65-125h-35m255 0h-35"/><circle cx="675" cy="250" r="42" fill="#18353b"/><path d="M658 250h34m-17-17v34"/></g><circle cx="675" cy="250" r="10" fill="#d8f56a"/>`;
}

function makeThumbnail(project) {
  const hue = (project.number * 47 + 165) % 360;
  const title = escapeHtml(project.title.length > 33 ? `${project.title.slice(0, 31)}…` : project.title);
  const category = escapeHtml(project.category.toUpperCase());
  const number = String(project.number).padStart(2, '0');
  const artwork = thumbnailArtwork(project, hue);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="560" viewBox="0 0 900 560">
<defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#0b1720"/><stop offset="1" stop-color="#142d34"/></linearGradient><radialGradient id="glow"><stop stop-color="hsl(${hue} 83% 58%)" stop-opacity=".26"/><stop offset="1" stop-color="hsl(${hue} 83% 58%)" stop-opacity="0"/></radialGradient></defs>
<rect width="900" height="560" fill="url(#bg)"/><circle cx="665" cy="210" r="290" fill="url(#glow)"/>
<g fill="none" stroke="hsl(${hue} 70% 62%)" stroke-opacity=".28" stroke-width="2"><path d="M0 95h170l38 38h154"/><path d="M900 410H730l-44-44H590"/><path d="M120 560V440l48-48h90"/><path d="M820 0v115l-58 58h-62"/><circle cx="170" cy="95" r="5" fill="#70e0c0"/><circle cx="730" cy="410" r="5" fill="#70e0c0"/></g>
${artwork}
<text x="66" y="94" fill="#70e0c0" font-family="Arial,sans-serif" font-size="18" font-weight="700" letter-spacing="4">PROJECT ${number} · ${category}</text>
<text x="66" y="395" fill="#f3f7f5" font-family="Arial,sans-serif" font-size="34" font-weight="700">${title}</text>
<text x="66" y="440" fill="#9db0b4" font-family="Arial,sans-serif" font-size="19">${escapeHtml((project.components && project.components[0]) || project.category)} · connected ideas, built with hardware.</text>
</svg>`;
  fs.writeFileSync(path.join(THUMBNAILS, `${project.slug}.svg`), svg);
}

function sampleProjects() {
  const projects = [];
  sampleFamilies.forEach((family, familyIndex) => {
    variations.forEach(([variant, action], variantIndex) => {
      const number = familyIndex * variations.length + variantIndex + 1;
      const title = `${family.prefix} ${family.subject} ${variant}`;
      const slug = `project-${String(number).padStart(2, '0')}`;
      const description = `A ${family.subject.toLowerCase()} prototype that ${action}, using ${family.parts[0]} and a practical, modular design.`;
      const code = `from time import sleep\n\nwhile True:\n    reading = read_sensor()  # replace with your sensor driver\n    print("${title}: ", reading)\n    update_outputs(reading)\n    sleep(2)`;
      const markdown = `# ${title}\n\n${description}\n\n## Overview\n\nThis sample project demonstrates a reliable ${family.category.toLowerCase()} workflow. It reads the connected sensors, processes the measurements locally, and makes the result available for monitoring and control.\n\n## Category\n\n${family.category}\n\n## Difficulty\n\nIntermediate\n\n## Components Required\n\n${family.parts.map((part) => `- ${part}`).join('\n')}\n- Breadboard and jumper wires\n\n## Wiring and Setup\n\n1. Connect the sensors to the board using the appropriate voltage and GPIO pins.\n2. Join grounds and verify the power requirements for every module.\n3. Install the board's runtime and required sensor libraries.\n4. Configure the network and threshold values for your setup.\n\n## How It Works\n\nThe controller periodically samples the sensors, applies basic validation, and ${action}. Keep the sensor wiring short and test each module independently before assembling the full system.\n\n## Example Code\n\n\`\`\`python\n${code}\n\`\`\`\n\n## Future Improvements\n\n- Add persistent settings and calibration.\n- Secure network access and provide meaningful device status.\n- Record measurements for comparison over time.\n\n## Author\n\n**Venkataramana Budisetti**  \nDevOps and IOT and Robotics Engineer\n`;
      const sampleMarkdown = markdown.replace(
        '**Venkataramana Budisetti**  \nDevOps and IOT and Robotics Engineer',
        '**Venkataramana Budisetti**\n\nDevOps and IOT and Robotics Engineer',
      );
      projects.push({
        number, slug, title, description, category: family.category, difficulty: 'Intermediate',
        components: [...family.parts, 'Breadboard and jumper wires'], image: `assets/project-thumbnails/${slug}.svg`,
        folder: null, markdown: sampleMarkdown,
      });
    });
  });
  return projects;
}

function ensureUniqueImages(projects) {
  const hashes = new Set();
  for (const project of projects) {
    if (project.image.startsWith('assets/')) continue;
    const imageFile = path.join(ROOT, project.image);
    const hash = crypto.createHash('sha256').update(fs.readFileSync(imageFile)).digest('hex');
    if (hashes.has(hash)) {
      project.image = `assets/project-thumbnails/${project.slug}.svg`;
    } else {
      hashes.add(hash);
    }
  }
}

function discoverProjects() {
  const nestedRoot = path.join(ROOT, 'projects');
  const rootHasProjects = fs.existsSync(nestedRoot) && fs.statSync(nestedRoot).isDirectory()
    && fs.readdirSync(nestedRoot, { withFileTypes: true }).some((entry) =>
      entry.isDirectory() && fs.existsSync(path.join(nestedRoot, entry.name, 'README.md')));
  const projectRoot = rootHasProjects ? nestedRoot : ROOT;
  const entries = fs.readdirSync(projectRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== 'assets')
    .filter((entry) => fs.existsSync(path.join(projectRoot, entry.name, 'README.md')))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

  return entries.map((entry, index) => {
    const folderPath = path.join(projectRoot, entry.name);
    const relativeFolder = path.relative(ROOT, folderPath).split(path.sep).join('/');
    const markdown = fs.readFileSync(path.join(folderPath, 'README.md'), 'utf8');
    const title = markdownTitle(markdown, entry.name);
    const slug = `project-${String(index + 1).padStart(2, '0')}`;
    const description = markdownSummary(markdown, title);
    const category = categoryFor(title, markdown);
    const components = extractComponents(markdown);
    const image = imagePathFor(folderPath, relativeFolder, slug);
    let body = markdown;
    body = body.replace(/^(!\[[^\]]*\]\()((?!https?:|data:|\/)[^)]+)(\))/gm, (_, before, source, after) => {
      const joined = path.posix.join(relativeFolder, source.replace(/\\/g, '/'));
      return `${before}${encodeURI(joined)}${after}`;
    });
    return {
      number: index + 1, slug, title, description, category, difficulty: difficultyFor(markdown),
      components, image, folder: relativeFolder, markdown: body,
    };
  });
}

function writeCloudflareBundle(projects, projectData) {
  fs.mkdirSync(CLOUDFLARE_OUTPUT, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(CLOUDFLARE_OUTPUT, 'index.html'));
  fs.writeFileSync(path.join(CLOUDFLARE_OUTPUT, 'projects-data.json'), projectData, 'utf8');

  const copiedAssets = new Set();
  function copyImage(relativePath) {
    const normalized = relativePath.replace(/\\/g, '/');
    const source = path.resolve(ROOT, normalized);
    if (!source.startsWith(`${ROOT}${path.sep}`)) {
      throw new Error(`Image path escapes the repository: ${relativePath}`);
    }
    if (copiedAssets.has(normalized)) return;
    if (!fs.existsSync(source)) throw new Error(`Missing project image: ${relativePath}`);
    const destination = path.join(CLOUDFLARE_OUTPUT, normalized);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(source, destination);
    copiedAssets.add(normalized);
  }

  for (const project of projects) {
    copyImage(project.image);
    if (!project.folder) continue;

    const projectPath = path.resolve(ROOT, project.folder);
    if (!projectPath.startsWith(`${ROOT}${path.sep}`)) {
      throw new Error(`Project path escapes the repository: ${project.folder}`);
    }
    function copyProjectImages(directory) {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const source = path.join(directory, entry.name);
        if (entry.isDirectory()) {
          if (!['.git', 'node_modules', '.venv', '__pycache__'].includes(entry.name)) {
            copyProjectImages(source);
          }
        } else if (/\.(?:png|jpe?g|webp|svg|gif|avif)$/i.test(entry.name)) {
          copyImage(path.relative(ROOT, source).split(path.sep).join('/'));
        }
      }
    }
    copyProjectImages(projectPath);
  }
  return copiedAssets.size;
}

function main() {
  const sampleMode = process.argv.includes('--sample');
  const projects = sampleMode ? sampleProjects() : discoverProjects();
  const selected = projects.length ? projects : sampleProjects();

  ensureUniqueImages(selected);
  fs.mkdirSync(THUMBNAILS, { recursive: true });
  for (const project of selected) {
    if (project.image.startsWith('assets/')) makeThumbnail(project);
  }
  const projectData = `${JSON.stringify(selected, null, 2)}\n`;
  fs.writeFileSync(OUTPUT, projectData, 'utf8');
  const imageCount = writeCloudflareBundle(selected, projectData);
  console.log(`Wrote ${selected.length} projects to ${path.relative(ROOT, OUTPUT)}${sampleMode || !projects.length ? ' (sample data)' : ''}.`);
  console.log(`Prepared ${path.relative(ROOT, CLOUDFLARE_OUTPUT)} with index.html, project data, and ${imageCount} images.`);
}

if (process.argv.includes('--help')) {
  console.log('Usage: node build-projects.js [--sample]\n\nScans top-level project folders containing README.md and writes projects-data.json.\nUse --sample to generate 100 sample projects without reading project folders.');
} else {
  main();
}
