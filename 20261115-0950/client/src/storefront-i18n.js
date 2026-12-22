// 商城装修的多语言文本层
// 设计：中文稿是唯一编辑源；英/德不复制版式，只维护「中文原文 → 译文」的映射，
// 预览与发布时把同一份 HTML 里的文本节点替换掉，得到该语言的页面快照。
export const LAYOUT_LANGS = [['zh', '中文'], ['en', 'English'], ['de', 'Deutsch']];
export const BLOCK_LABELS = { hero: '主视觉横幅', 'product-grid': '商品展示区', 'image-text': '图文介绍', image: '单张图片', service: '服务保障', footer: '页脚信息', spacer: '留白间距' };
// 模板里还有几段没有 data-alsvid-block 的容器（导航、引导区、页脚），按 class 兜底命名
const CLASS_LABELS = {
  'alsvid-storefront': '页面主体',
  'storefront-nav': '顶部导航',
  intro: '引导介绍区',
  hero: '主视觉横幅',
  'model-grid': '商品展示区',
  editorial: '图文介绍',
  'service-row': '服务保障',
  'storefront-footer': '页脚',
};

const SKIP_TAGS = ['SCRIPT', 'STYLE', 'NOSCRIPT'];
// 只处理含文字的节点：纯数字、日期、箭头、编号（01 / 04）跳过
const TRANSLATABLE = /[\p{L}]/u;

function parseFragment(html) {
  return new DOMParser().parseFromString('<div id="alsvid-root">' + String(html || '') + '</div>', 'text/html');
}
function textNodesOf(root) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  let node = walker.nextNode();
  while (node) { nodes.push(node); node = walker.nextNode(); }
  return nodes;
}
function normalized(node) {
  const tag = node.parentElement?.tagName;
  if (!tag || SKIP_TAGS.includes(tag)) return '';
  const text = node.nodeValue.replace(/\s+/g, ' ').trim();
  return text && TRANSLATABLE.test(text) ? text : '';
}

// 画布里的文案清单（按原文去重，附出现次数），翻译面板与覆盖率都基于它
export function canvasStrings(html) {
  const doc = parseFragment(html), root = doc.getElementById('alsvid-root');
  if (!root) return [];
  const seen = new Map();
  for (const node of textNodesOf(root)) {
    const text = normalized(node);
    if (!text) continue;
    seen.set(text, (seen.get(text) || 0) + 1);
  }
  return Array.from(seen, ([text, count]) => ({ text, count }));
}

// 用文本层渲染该语言页面；缺译文的节点包一层虚线标记，一眼看出差哪几条
export function translateHtml(html, dict) {
  const doc = parseFragment(html), root = doc.getElementById('alsvid-root');
  if (!root) return '';
  for (const node of textNodesOf(root)) {
    const text = normalized(node);
    if (!text) continue;
    const raw = node.nodeValue, hit = dict?.[text];
    if (typeof hit === 'string' && hit.trim()) {
      // 不能写成 raw.replace(text, hit)：清单里的 key 经过空白归一化，
      // 而原文常带全角空格（如「探索整车　→」），replace 找不到就会静默不替换。
      // 这里只保留首尾空白，中间整体换成译文。
      const lead = (raw.match(/^\s*/) || [''])[0], tail = (raw.match(/\s*$/) || [''])[0];
      node.nodeValue = lead + hit + tail;
    } else {
      const mark = doc.createElement('span');
      mark.className = 'alsvid-untranslated';
      mark.setAttribute('data-untranslated', text);
      mark.title = '待翻译：' + text;
      mark.textContent = raw;
      node.parentNode.replaceChild(mark, node);
    }
  }
  return root.innerHTML;
}

export function localeDocument(html, css, dict) {
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' + (css || '') +
    '</style><style>.alsvid-untranslated{outline:1px dashed #d97706;outline-offset:2px;background:rgba(253,230,138,.16)}</style></head><body>' +
    translateHtml(html, dict) + '</body></html>';
}

export function coverageOf(strings, dict) {
  if (!strings.length) return 100;
  const done = strings.filter(item => String(dict?.[item.text] || '').trim()).length;
  return Math.round(done * 100 / strings.length);
}

// 按 data-alsvid-block 找区块。
// 注意：不能用 getWrapper().find('[data-alsvid-block]')——grapesjs 的 find 是
// jQuery 的 DOM 查询（this.view.$el.find(query)），依赖画布已渲染，且不包含自身；
// 刚 setComponents 或画布未挂载时恒返回空数组。这里直接遍历组件模型树。
export function findBlocks(editor, key) {
  const out = [];
  const wrapper = editor?.getWrapper?.();
  if (!wrapper) return out;
  const walk = parent => {
    const kids = parent.components?.();
    if (!kids || typeof kids.forEach !== 'function') return;
    kids.forEach(comp => {
      const block = (comp.getAttributes?.() || {})['data-alsvid-block'];
      if (block && (!key || block === key)) out.push(comp);
      walk(comp);
    });
  };
  walk(wrapper);
  return out;
}

// 给自动生成的区块起中文名，并展开两层，图层列表才看得懂（只影响图层显示，不改页面）
// 注意：grapesjs 的图层名取自 custom-name（setName），不是 name
export function nameLayers(editor) {
  const wrapper = editor?.getWrapper?.();
  if (!wrapper) return;
  try {
    const labelOf = (comp, depth) => {
      const key = (comp.getAttributes?.() || {})['data-alsvid-block'];
      if (BLOCK_LABELS[key]) return BLOCK_LABELS[key];
      // 只给页面主容器及其直接子节点按 class 兜底，避免把深层 div 也刷成中文名
      if (depth > 2) return '';
      const own = comp.getClasses?.() || [];
      const attr = String((comp.getAttributes?.() || {}).class || '');
      const classes = own.length ? own : attr.split(/\s+/).filter(Boolean);
      for (const name of classes) if (CLASS_LABELS[name]) return CLASS_LABELS[name];
      return '';
    };
    const visit = (comp, depth) => {
      // getName() 在没有自定义名时会回退成标签名（Section/Div），必须用 custom-name 判断是否已命名
      const label = labelOf(comp, depth);
      if (label && !comp.get('custom-name')) comp.setName(label);
      const kids = comp.components?.();
      if (!kids || typeof kids.forEach !== 'function') return;
      kids.forEach(child => visit(child, depth + 1));
    };
    const kids = wrapper.components?.();
    if (kids && typeof kids.forEach === 'function') kids.forEach(child => visit(child, 1));
    // 图层面板的“展开”状态就是组件自身的 open 属性；
    // 根节点“页面”是 wrapper 本身，只展开它的子节点是看不到内容的，必须连 wrapper 一起打开。
    // 只展开两层（页面 → 容器 → 各区块），再往下交给用户自己点，否则树会拉得很长。
    const expand = (comp, depth) => {
      const list = comp.components?.();
      if (!list || typeof list.forEach !== 'function' || !list.length) return;
      if (depth > 1) return;
      comp.set('open', true);
      list.forEach(child => expand(child, depth + 1));
    };
    expand(wrapper, 0);
  } catch (_) { /* 命名只是可读性优化，失败不影响编辑 */ }
}
