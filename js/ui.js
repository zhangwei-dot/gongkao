function el(tag, attrs = {}, ...children) {
    const e = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
        if (k === 'className') e.className = v;
        else if (k === 'dataset') Object.entries(v).forEach(([dk, dv]) => { e.dataset[dk] = dv; });
        else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
        else e.setAttribute(k, v);
    });
    children.forEach((c) => {
        if (typeof c === 'string') e.appendChild(document.createTextNode(c));
        else if (c instanceof Node) e.appendChild(c);
    });
    return e;
}

function showToast(msg, type = '') {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.className = 'toast show ' + type;
    clearTimeout(toast._timeout);
    toast._timeout = setTimeout(() => {
        toast.className = 'toast';
    }, 2500);
}

function showPage(name) {
    document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
    const page = document.getElementById('page-' + name);
    if (page) page.classList.add('active');

    document.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tab === name);
    });

    const header = document.getElementById('app-header');
    if (name === 'home') {
        header.classList.remove('show-back');
    } else {
        header.classList.add('show-back');
    }
}

function formatPercent(part, total) {
    if (total === 0) return '-';
    return Math.round((part / total) * 100) + '%';
}

function getModuleClass(module) {
    const map = {
        'common_sense': 'module-cs',
        'verbal': 'module-vb',
        'quantitative': 'module-qt',
        'judgment': 'module-jg',
        'data_analysis': 'module-da'
    };
    return map[module] || '';
}

function getModuleName(module) {
    const map = {
        'common_sense': '常识判断',
        'verbal': '言语理解',
        'quantitative': '数量关系',
        'judgment': '判断推理',
        'data_analysis': '资料分析'
    };
    return map[module] || module;
}

function getModuleIcon(module) {
    const map = {
        'common_sense': '💡',
        'verbal': '📖',
        'quantitative': '🔢',
        'judgment': '🧩',
        'data_analysis': '📊'
    };
    return map[module] || '📝';
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

export { el, showToast, showPage, formatPercent, getModuleClass, getModuleName, getModuleIcon, escapeHtml };
