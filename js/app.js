import { Storage } from './storage.js';
import { askClaude, generateQuestion, streamResponse } from './api.js';
import { SYSTEM_PROMPT, MODULE_NAMES, QUESTION_COUNT_OPTIONS } from './system-prompt.js';
import { OFFLINE_QUESTIONS } from './offline-questions.js';
import {
    el, showToast, showPage, formatPercent,
    getModuleClass, getModuleName, getModuleIcon, escapeHtml
} from './ui.js';

// ====== App State ======
const state = {
    currentTab: 'home',
    quizMode: false,
    quizQuestions: [],
    quizIndex: 0,
    quizAnswers: [],
    quizAnswered: false,
    quizStartTime: 0,
    quizTimerInterval: null,
    isStreaming: false
};

// ====== Init ======
function init() {
    registerSW();
    loadHomePage();
    loadPracticePage();
    loadChatHistory();
    loadProfilePage();
    bindEvents();
    checkDailyStreak();
}

function registerSW() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
}

function checkDailyStreak() {
    Storage.updateStreak();
}

// ====== Event Bindings ======
function bindEvents() {
    // Tab switching
    document.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            if (tab === state.currentTab && !state.quizMode) return;
            if (state.quizMode && tab !== state.currentTab) {
                if (!confirm('确定要退出答题吗？当前进度将丢失。')) return;
                endQuiz();
            }
            state.currentTab = tab;
            showPage(tab);
            document.getElementById('header-title').textContent =
                tab === 'home' ? '考公智能助手' :
                tab === 'practice' ? '模块专项' :
                tab === 'chat' ? 'AI对话' :
                '我的';
        });
    });

    // Daily start
    document.getElementById('btn-start-daily').addEventListener('click', startDailyQuiz);

    // Quick actions
    document.querySelectorAll('.quick-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const action = btn.dataset.action;
            if (action === 'random') startRandomQuiz();
            if (action === 'weak') startWeakQuiz();
            if (action === 'review') startReviewQuiz();
        });
    });

    // Practice
    document.getElementById('btn-module-start').addEventListener('click', startModuleQuiz);

    // Chat
    document.getElementById('btn-send').addEventListener('click', sendChatMessage);
    const chatInput = document.getElementById('chat-input');
    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendChatMessage();
        }
    });
    chatInput.addEventListener('input', () => {
        chatInput.style.height = 'auto';
        chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + 'px';
    });
    document.querySelectorAll('.prompt-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
            document.getElementById('chat-input').value = chip.dataset.prompt;
            sendChatMessage();
        });
    });

    // Quiz
    document.getElementById('btn-quiz-close').addEventListener('click', () => {
        if (confirm('确定要退出答题吗？当前进度将丢失。')) endQuiz();
    });
    document.getElementById('btn-submit').addEventListener('click', submitAnswer);
    document.getElementById('btn-next').addEventListener('click', nextQuestion);
    document.getElementById('btn-prev').addEventListener('click', prevQuestion);

    // Profile
    document.getElementById('btn-save-key').addEventListener('click', saveApiKey);
    document.getElementById('btn-toggle-key').addEventListener('click', toggleApiKeyVisibility);
    document.getElementById('model-select').addEventListener('change', (e) => {
        Storage.setModel(e.target.value);
        showToast('模型已切换');
    });
    document.getElementById('btn-clear-chat').addEventListener('click', () => {
        Storage.clearChatHistory();
        document.getElementById('chat-messages').innerHTML = '';
        showToast('对话历史已清除');
    });
    document.getElementById('btn-clear-stats').addEventListener('click', () => {
        if (confirm('确定要重置所有学习数据吗？此操作不可恢复！')) {
            Storage.clearAllData();
            loadProfilePage();
            loadHomePage();
            loadPracticePage();
            showToast('数据已重置');
        }
    });
    document.getElementById('btn-export').addEventListener('click', exportData);
}

// ====== Home Page ======
function loadHomePage() {
    const streak = Storage.getStreak();
    const todayCount = Storage.getTodayCount();
    const stats = Storage.getStats();

    document.getElementById('streak-count').textContent = streak.count;
    document.getElementById('today-count').textContent = todayCount;
    document.getElementById('accuracy-display').textContent = formatPercent(stats.correctQuestions, stats.totalQuestions);

    // Show daily questions preview
    renderDailyQuestionPreview();
}

function renderDailyQuestionPreview() {
    const container = document.getElementById('daily-questions');
    const dailyIds = Storage.getDailyQuestions();
    let questions;

    if (dailyIds.length > 0) {
        questions = OFFLINE_QUESTIONS.filter((q) => dailyIds.includes(q.id));
    } else {
        // Pick random questions for preview
        const shuffled = [...OFFLINE_QUESTIONS].sort(() => Math.random() - 0.5);
        questions = shuffled.slice(0, 3);
    }

    container.innerHTML = questions.map((q, i) => `
        <div class="question-preview-card">
            <span class="q-module-tag ${getModuleClass(q.module)}">${getModuleName(q.module)}</span>
            <span class="q-preview-text">${escapeHtml(q.question.slice(0, 40))}...</span>
        </div>
    `).join('');
}

function startDailyQuiz() {
    const shuffled = [...OFFLINE_QUESTIONS].sort(() => Math.random() - 0.5);
    const questions = shuffled.slice(0, 10);
    const ids = questions.map((q) => q.id);
    Storage.setDailyQuestions(ids);
    startQuiz(questions, '今日练习');
}

function startRandomQuiz() {
    const shuffled = [...OFFLINE_QUESTIONS].sort(() => Math.random() - 0.5);
    startQuiz(shuffled.slice(0, 1), '随机一题');
}

function startWeakQuiz() {
    const moduleStats = Storage.getModuleStats();
    let weakest = 'common_sense';
    let lowest = Infinity;
    Object.entries(moduleStats).forEach(([mod, s]) => {
        const rate = s.total > 0 ? s.correct / s.total : 0;
        if (rate < lowest) {
            lowest = rate;
            weakest = mod;
        }
    });
    const questions = OFFLINE_QUESTIONS.filter((q) => q.module === weakest);
    startQuiz(questions.slice(0, 5), '弱项突击');
}

function startReviewQuiz() {
    const wrong = Storage.getWrongQuestions();
    if (wrong.length === 0) {
        showToast('暂无错题记录');
        return;
    }
    const questions = wrong.slice(0, 10).map((wq) => {
        const found = OFFLINE_QUESTIONS.find((q) => q.id === wq.id);
        return found || wq;
    }).filter(Boolean);

    if (questions.length === 0) {
        showToast('暂无离线错题可回顾');
        return;
    }
    startQuiz(questions, '错题回顾');
}

// ====== Practice Page ======
function loadPracticePage() {
    const moduleStats = Storage.getModuleStats();
    const container = document.getElementById('module-list');
    const modules = [
        { id: 'common_sense', desc: '政治/法律/历史/科技等' },
        { id: 'verbal', desc: '阅读理解/逻辑填空/语句表达' },
        { id: 'quantitative', desc: '数学运算/数字推理' },
        { id: 'judgment', desc: '图形/定义/类比/逻辑判断' },
        { id: 'data_analysis', desc: '增长率/比重/倍数/平均数' }
    ];

    let selectedModule = null;

    container.innerHTML = modules.map((m) => {
        const stats = moduleStats[m.id] || { total: 0, correct: 0 };
        const rate = formatPercent(stats.correct, stats.total);
        return `
            <div class="module-card" data-module="${m.id}">
                <span class="module-icon">${getModuleIcon(m.id)}</span>
                <div class="module-info">
                    <span class="module-name">${getModuleName(m.id)}</span>
                    <span class="module-desc">${m.desc}</span>
                </div>
                <div class="module-stats-right">
                    <span class="module-rate">${rate}</span>
                    <span class="module-count">${stats.total}题</span>
                </div>
            </div>
        `;
    }).join('');

    const btnStart = document.getElementById('btn-module-start');

    container.querySelectorAll('.module-card').forEach((card) => {
        card.addEventListener('click', () => {
            container.querySelectorAll('.module-card').forEach((c) => c.classList.remove('selected'));
            card.classList.add('selected');
            selectedModule = card.dataset.module;
            btnStart.disabled = false;
            btnStart.textContent = `开始${getModuleName(selectedModule)}练习 (10题)`;
        });
    });

    // Store selected module reference
    btnStart._getSelected = () => selectedModule;
}

function startModuleQuiz() {
    const btn = document.getElementById('btn-module-start');
    const module = btn._getSelected();
    if (!module) return;

    const questions = OFFLINE_QUESTIONS.filter((q) => q.module === module);
    if (questions.length === 0) {
        showToast('该模块暂无离线题目，请使用AI对话功能');
        return;
    }
    const shuffled = questions.sort(() => Math.random() - 0.5);
    startQuiz(shuffled.slice(0, Math.min(10, shuffled.length)), getModuleName(module));
}

// ====== Quiz System ======
function startQuiz(questions, title) {
    if (questions.length === 0) {
        showToast('没有可用题目');
        return;
    }

    state.quizMode = true;
    state.quizQuestions = questions;
    state.quizIndex = 0;
    state.quizAnswers = new Array(questions.length).fill(-1);
    state.quizStartTime = Date.now();

    document.getElementById('header-title').textContent = title;
    document.getElementById('quiz-overlay').classList.add('active');
    document.getElementById('tab-bar').style.display = 'none';

    startQuizTimer();
    renderQuizQuestion();
}

function endQuiz() {
    state.quizMode = false;
    document.getElementById('quiz-overlay').classList.remove('active');
    document.getElementById('tab-bar').style.display = '';
    document.getElementById('header-title').textContent = '考公智能助手';
    stopQuizTimer();
    loadHomePage();
    loadProfilePage();
    loadPracticePage();
}

function startQuizTimer() {
    state.quizStartTime = Date.now();
    state.quizTimerInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - state.quizStartTime) / 1000);
        const min = Math.floor(elapsed / 60);
        const sec = elapsed % 60;
        document.getElementById('quiz-timer').textContent = `⏱ ${min}:${sec.toString().padStart(2, '0')}`;
    }, 1000);
}

function stopQuizTimer() {
    if (state.quizTimerInterval) {
        clearInterval(state.quizTimerInterval);
        state.quizTimerInterval = null;
    }
}

function renderQuizQuestion() {
    const q = state.quizQuestions[state.quizIndex];
    const total = state.quizQuestions.length;
    const idx = state.quizIndex;

    document.getElementById('quiz-progress').textContent = `${idx + 1}/${total}`;
    document.getElementById('quiz-module-tag').innerHTML =
        `<span class="tag ${getModuleClass(q.module)}">${getModuleName(q.module)}</span>`;
    document.getElementById('quiz-question').textContent = q.question;

    const selected = state.quizAnswers[idx];
    const optionsEl = document.getElementById('quiz-options');
    optionsEl.innerHTML = q.options.map((opt, i) => {
        const letter = String.fromCharCode(65 + i);
        const text = opt.replace(/^[A-D][.、\s]+/, '');
        const selClass = selected === i ? 'selected' : '';
        return `
            <div class="option-item ${selClass}" data-index="${i}">
                <span class="option-letter">${letter}</span>
                <span class="option-text">${text}</span>
            </div>
        `;
    }).join('');

    optionsEl.querySelectorAll('.option-item').forEach((item) => {
        item.addEventListener('click', () => {
            if (state.quizAnswered) return;
            state.quizAnswers[state.quizIndex] = parseInt(item.dataset.index);
            optionsEl.querySelectorAll('.option-item').forEach((el) => el.classList.remove('selected'));
            item.classList.add('selected');
            document.getElementById('btn-submit').disabled = false;
        });
    });

    // Answer section
    document.getElementById('quiz-answer').style.display = 'none';
    document.getElementById('btn-submit').style.display = '';
    document.getElementById('btn-submit').disabled = selected === -1;
    document.getElementById('btn-next').style.display = 'none';
    document.getElementById('btn-prev').style.display = state.quizIndex > 0 ? '' : 'none';
    state.quizAnswered = false;
}

function submitAnswer() {
    const idx = state.quizIndex;
    const q = state.quizQuestions[idx];
    const userAnswer = state.quizAnswers[idx];

    if (userAnswer === -1) {
        showToast('请先选择一个选项');
        return;
    }

    state.quizAnswered = true;
    const isCorrect = userAnswer === q.answer;

    // Record
    Storage.updateStats(isCorrect);
    Storage.updateModuleStats(q.module, isCorrect);
    Storage.incrementTodayCount();
    Storage.updateStreak();

    if (!isCorrect) {
        Storage.addWrongQuestion({
            id: q.id,
            module: q.module,
            question: q.question,
            options: q.options,
            answer: q.answer,
            userAnswer
        });
    }

    // Show answer
    const answerSection = document.getElementById('quiz-answer');
    answerSection.style.display = '';

    const correctLetter = String.fromCharCode(65 + q.answer);
    const correctText = q.options[q.answer].replace(/^[A-D][.、\s]+/, '');

    document.getElementById('answer-status').innerHTML = isCorrect
        ? `<span class="status-correct">✅ 回答正确！</span>`
        : `<span class="status-wrong">❌ 回答错误</span>
           <span class="correct-answer">正确答案: ${correctLetter}. ${escapeHtml(correctText)}</span>`;

    document.getElementById('answer-analysis').innerHTML = `
        <div class="analysis-title">📝 解析</div>
        <div class="analysis-content">${escapeHtml(q.analysis)}</div>
    `;

    // Highlight correct/wrong
    const optionsEl = document.getElementById('quiz-options');
    optionsEl.querySelectorAll('.option-item').forEach((item) => {
        const i = parseInt(item.dataset.index);
        if (i === q.answer) item.classList.add('correct');
        if (i === userAnswer && !isCorrect) item.classList.add('wrong');
        item.style.pointerEvents = 'none';
    });

    // Switch buttons
    document.getElementById('btn-submit').style.display = 'none';
    document.getElementById('btn-next').style.display = '';
    document.getElementById('btn-next').textContent =
        state.quizIndex < state.quizQuestions.length - 1 ? '下一题' : '完成';
}

function nextQuestion() {
    if (state.quizIndex < state.quizQuestions.length - 1) {
        state.quizIndex++;
        renderQuizQuestion();
    } else {
        finishQuiz();
    }
}

function prevQuestion() {
    if (state.quizIndex > 0) {
        state.quizIndex--;
        state.quizAnswered = false;
        renderQuizQuestion();
    }
}

function finishQuiz() {
    const total = state.quizQuestions.length;
    const correct = state.quizAnswers.reduce((sum, ans, i) => {
        return sum + (ans === state.quizQuestions[i].answer ? 1 : 0);
    }, 0);
    const elapsed = Math.floor((Date.now() - state.quizStartTime) / 1000);
    const min = Math.floor(elapsed / 60);
    const sec = elapsed % 60;

    const overlay = document.getElementById('quiz-overlay');
    overlay.querySelector('.quiz-body').innerHTML = `
        <div class="quiz-result">
            <div class="result-icon">${correct === total ? '🎉' : correct >= total / 2 ? '👍' : '💪'}</div>
            <div class="result-score">${correct}/${total}</div>
            <div class="result-rate">正确率 ${Math.round((correct / total) * 100)}%</div>
            <div class="result-time">用时 ${min}分${sec}秒</div>
            <div class="result-msg">
                ${correct === total ? '全部正确，太厉害了！' :
                  correct >= total * 0.8 ? '非常棒，继续加油！' :
                  correct >= total * 0.6 ? '表现不错，还有进步空间~' :
                  '继续努力，多练习一定能提高！'}
            </div>
            <button class="btn-primary btn-large" onclick="location.reload()">返回首页</button>
        </div>
    `;

    document.getElementById('quiz-answer').style.display = 'none';
    document.getElementById('btn-submit').style.display = 'none';
    document.getElementById('btn-next').style.display = 'none';
    document.getElementById('btn-prev').style.display = 'none';
    document.querySelector('.quiz-footer').style.display = 'none';
    stopQuizTimer();

    loadHomePage();
    loadProfilePage();
}

// ====== Chat Page ======
function loadChatHistory() {
    const history = Storage.getChatHistory();
    const container = document.getElementById('chat-messages');
    if (history.length === 0) {
        container.innerHTML = `
            <div class="chat-empty">
                <div class="chat-empty-icon">🎓</div>
                <div>你好！我是考公智能辅导老师</div>
                <div class="chat-empty-hint">你可以发送题目让我解析，或让我出题给你练习</div>
            </div>
        `;
        return;
    }

    container.innerHTML = history.map((msg) => `
        <div class="chat-msg ${msg.role}">
            <div class="msg-content">${escapeHtml(msg.content)}</div>
        </div>
    `).join('');
    container.scrollTop = container.scrollHeight;
}

async function sendChatMessage() {
    const input = document.getElementById('chat-input');
    const message = input.value.trim();
    if (!message || state.isStreaming) return;

    if (!Storage.hasApiKey()) {
        showToast('请先在"我的"页面配置API Key', 'error');
        return;
    }

    input.value = '';
    input.style.height = 'auto';
    state.isStreaming = true;

    const container = document.getElementById('chat-messages');
    // Remove empty state if present
    if (container.querySelector('.chat-empty')) {
        container.innerHTML = '';
    }

    // Show user message
    Storage.addChatMessage('user', message);
    const userMsg = el('div', { className: 'chat-msg user' },
        el('div', { className: 'msg-content' }, escapeHtml(message))
    );
    container.appendChild(userMsg);

    // Show thinking indicator
    const thinking = el('div', { className: 'chat-msg assistant thinking' },
        el('div', { className: 'msg-content' }, '思考中...')
    );
    container.appendChild(thinking);
    container.scrollTop = container.scrollHeight;

    try {
        const response = await askClaude(message, { stream: true });
        const assistantMsg = el('div', { className: 'chat-msg assistant' },
            el('div', { className: 'msg-content' }, '')
        );
        thinking.replaceWith(assistantMsg);

        let fullText = '';
        for await (const chunk of streamResponse(response)) {
            fullText += chunk;
            assistantMsg.querySelector('.msg-content').textContent = fullText;
            container.scrollTop = container.scrollHeight;
        }

        Storage.addChatMessage('assistant', fullText);
    } catch (err) {
        thinking.remove();
        const errMsg = el('div', { className: 'chat-msg assistant error' },
            el('div', { className: 'msg-content' }, '❌ ' + escapeHtml(err.message))
        );
        container.appendChild(errMsg);
    }

    state.isStreaming = false;
    container.scrollTop = container.scrollHeight;
}

// ====== Profile Page ======
function loadProfilePage() {
    const apiKey = Storage.getApiKey();
    const model = Storage.getModel();
    const stats = Storage.getStats();
    const streak = Storage.getStreak();
    const moduleStats = Storage.getModuleStats();

    document.getElementById('api-key').value = apiKey ? '••••••••' + apiKey.slice(-4) : '';
    document.getElementById('model-select').value = model;

    document.getElementById('stat-total').textContent = stats.totalQuestions;
    document.getElementById('stat-correct').textContent = stats.correctQuestions;
    document.getElementById('stat-rate').textContent = formatPercent(stats.correctQuestions, stats.totalQuestions);
    document.getElementById('stat-streak').textContent = streak.count;

    // Module stats
    const moduleContainer = document.getElementById('module-stats');
    const modules = ['common_sense', 'verbal', 'quantitative', 'judgment', 'data_analysis'];
    moduleContainer.innerHTML = modules.map((m) => {
        const s = moduleStats[m] || { total: 0, correct: 0 };
        return `
            <div class="module-stat-row">
                <span class="ms-icon">${getModuleIcon(m)}</span>
                <span class="ms-name">${getModuleName(m)}</span>
                <div class="ms-bar-bg">
                    <div class="ms-bar-fill ${getModuleClass(m)}" style="width:${s.total > 0 ? (s.correct / s.total * 100) : 0}%"></div>
                </div>
                <span class="ms-rate">${formatPercent(s.correct, s.total)}</span>
            </div>
        `;
    }).join('');
}

function saveApiKey() {
    const input = document.getElementById('api-key');
    const val = input.value.trim();
    if (!val) {
        showToast('请输入API Key', 'error');
        return;
    }
    Storage.setApiKey(val);
    input.value = '••••••••' + val.slice(-4);
    showToast('API Key 已保存');
}

function toggleApiKeyVisibility() {
    const input = document.getElementById('api-key');
    if (input.type === 'password') {
        input.type = 'text';
        input.value = Storage.getApiKey();
    } else {
        input.type = 'password';
        const key = Storage.getApiKey();
        input.value = key ? '••••••••' + key.slice(-4) : '';
    }
}

function exportData() {
    const data = Storage.exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gongkao-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('数据已导出');
}

// ====== Start ======
document.addEventListener('DOMContentLoaded', init);
