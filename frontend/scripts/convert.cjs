const fs = require('fs'), path = require('path');
const HTMLtoJSX = require('htmltojsx');
const SRC = '/home/claude/stitch/stitch_heartcare_clinic_system_ui';
const ROUTES = {
  'scr-01-auth': '/dang-nhap', 'scr-02-home-ai-triage': '/', 'scr-03-booking': '/dat-lich', 'scr-04-my-appointments': '/lich-hen',
  'scr-05-health-profile': '/ho-so', 'scr-06-reception-dispatch': '/le-tan', 'scr-07-doctor-schedules-patients': '/lich-bac-si',
  'scr-08-patient-queue': '/hang-doi', 'scr-09-consultation-prescription': '/kham-benh', 'scr-10-system-admin': '/quan-tri', 'scr-11-clinic-catalog': '/danh-muc'
};
const dirs = fs.readdirSync(SRC).filter(d => d.startsWith('scr_')).sort();
const out = [];
dirs.forEach((d, i) => {
  let s = fs.readFileSync(path.join(SRC, d, 'code.html'), 'utf8');
  let body = s.match(/<body[^>]*>([\s\S]*)<\/body>/)[1];
  body = body.replace(/<script[\s\S]*?<\/script>/g, '');
  body = body.replace(/href="\.\.\/(scr-[\w-]+)\/[^"]+"/g, (m, k) => `href="#${ROUTES[k] || '/'}"`);
  body = body.replace(/\sonclick="([^"]*)"/g, (m, v) => ` data-hc-click="${v.replace(/&#39;/g, "'")}"`);
  body = body.replace(/\sonsubmit="([^"]*)"/g, ' data-hc-submit="1"');
  let jsx = new HTMLtoJSX({ createClass: false }).convert(body);
  jsx = jsx.replace(/data-hc-click="([^"]*)"/g, (m, v) => `onClick={() => window.hc && window.hc.${v.trim().replace(/;$/, '')}}`);
  jsx = jsx.replace(/data-hc-submit=("1"|\{1\})/g, 'onSubmit={hcSubmit}');
  // svg attrs safety
  jsx = jsx.replace(/\s(stroke|fill|clip|font|text|stop)-([a-z]+)=/g, (m, a, b) => ` ${a}${b[0].toUpperCase()}${b.slice(1)}=`);
  const n = String(i + 1).padStart(2, '0');
  const title = (s.match(/<title>([^<]*)/) || [])[1] || '';
  const code = `// ${title.replace(/&amp;/g, '&')} — chuyển từ Stitch\nimport { hcSubmit } from '../lib/fx';\n\nexport default function Scr${n}() {\n  return (\n    <>\n${jsx}\n    </>\n  );\n}\n`;
  fs.writeFileSync(`src/pages/Scr${n}.jsx`, code);
  out.push({ n, dir: d, title: title.replace(/&amp;/g, '&'), route: Object.values(ROUTES)[i] });
});
fs.writeFileSync('scripts/pages.json', JSON.stringify(out, null, 1));
console.log(out.map(o => o.n + ' ' + o.route + ' ' + o.title).join('\n'));
