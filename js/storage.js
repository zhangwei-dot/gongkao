const STORAGE_KEYS = {
    API_KEY: 'gk_api_key',
    MODEL: 'gk_model',
    STATS: 'gk_stats',
    CHAT_HISTORY: 'gk_chat_history',
    STREAK: 'gk_streak',
    TODAY: 'gk_today',
    WRONG_QUESTIONS: 'gk_wrong',
    MODULE_STATS: 'gk_module_stats',
    DAILY_QUESTIONS: 'gk_daily_questions'
};

function safeGet(key, fallback = null) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function safeSet(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        return false;
    }
}

const Storage = {
    getApiKey() {
        const encoded = localStorage.getItem(STORAGE_KEYS.API_KEY);
        if (!encoded) return '';
        try {
            return atob(encoded);
        } catch {
            return encoded;
        }
    },

    setApiKey(key) {
        if (!key.trim()) {
            localStorage.removeItem(STORAGE_KEYS.API_KEY);
            return;
        }
        localStorage.setItem(STORAGE_KEYS.API_KEY, btoa(key.trim()));
    },

    hasApiKey() {
        return !!this.getApiKey();
    },

    getModel() {
        return localStorage.getItem(STORAGE_KEYS.MODEL) || 'claude-sonnet-4-6';
    },

    setModel(model) {
        localStorage.setItem(STORAGE_KEYS.MODEL, model);
    },

    getStats() {
        return safeGet(STORAGE_KEYS.STATS, {
            totalQuestions: 0,
            correctQuestions: 0,
        });
    },

    updateStats(isCorrect) {
        const stats = this.getStats();
        stats.totalQuestions++;
        if (isCorrect) stats.correctQuestions++;
        safeSet(STORAGE_KEYS.STATS, stats);
        return stats;
    },

    getModuleStats() {
        return safeGet(STORAGE_KEYS.MODULE_STATS, {});
    },

    updateModuleStats(module, isCorrect) {
        const stats = this.getModuleStats();
        if (!stats[module]) {
            stats[module] = { total: 0, correct: 0 };
        }
        stats[module].total++;
        if (isCorrect) stats[module].correct++;
        safeSet(STORAGE_KEYS.MODULE_STATS, stats);
        return stats;
    },

    getStreak() {
        return safeGet(STORAGE_KEYS.STREAK, { count: 0, lastDate: '' });
    },

    updateStreak() {
        const today = new Date().toISOString().slice(0, 10);
        const streak = this.getStreak();
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

        if (streak.lastDate === today) return streak;

        if (streak.lastDate === yesterday) {
            streak.count++;
        } else if (streak.lastDate !== today) {
            streak.count = 1;
        }
        streak.lastDate = today;
        safeSet(STORAGE_KEYS.STREAK, streak);
        return streak;
    },

    getTodayCount() {
        const today = new Date().toISOString().slice(0, 10);
        const data = safeGet(STORAGE_KEYS.TODAY, { date: '', count: 0 });
        if (data.date !== today) return 0;
        return data.count;
    },

    incrementTodayCount() {
        const today = new Date().toISOString().slice(0, 10);
        const data = safeGet(STORAGE_KEYS.TODAY, { date: '', count: 0 });
        if (data.date !== today) {
            data.date = today;
            data.count = 1;
        } else {
            data.count++;
        }
        safeSet(STORAGE_KEYS.TODAY, data);
        return data.count;
    },

    getChatHistory() {
        return safeGet(STORAGE_KEYS.CHAT_HISTORY, []);
    },

    addChatMessage(role, content) {
        const history = this.getChatHistory();
        history.push({ role, content, time: Date.now() });
        if (history.length > 200) {
            history.splice(0, history.length - 200);
        }
        safeSet(STORAGE_KEYS.CHAT_HISTORY, history);
        return history;
    },

    clearChatHistory() {
        localStorage.removeItem(STORAGE_KEYS.CHAT_HISTORY);
    },

    getWrongQuestions() {
        return safeGet(STORAGE_KEYS.WRONG_QUESTIONS, []);
    },

    addWrongQuestion(q) {
        const list = this.getWrongQuestions();
        list.unshift({
            ...q,
            wrongTime: Date.now()
        });
        if (list.length > 100) list.length = 100;
        safeSet(STORAGE_KEYS.WRONG_QUESTIONS, list);
    },

    clearWrongQuestions() {
        localStorage.removeItem(STORAGE_KEYS.WRONG_QUESTIONS);
    },

    getDailyQuestions() {
        const today = new Date().toISOString().slice(0, 10);
        const data = safeGet(STORAGE_KEYS.DAILY_QUESTIONS, { date: '', ids: [] });
        if (data.date !== today) return [];
        return data.ids;
    },

    setDailyQuestions(ids) {
        const today = new Date().toISOString().slice(0, 10);
        safeSet(STORAGE_KEYS.DAILY_QUESTIONS, { date: today, ids });
    },

    clearAllData() {
        Object.values(STORAGE_KEYS).forEach((key) => {
            localStorage.removeItem(key);
        });
    },

    exportData() {
        const data = {};
        Object.values(STORAGE_KEYS).forEach((key) => {
            const raw = localStorage.getItem(key);
            if (raw) {
                data[key] = JSON.parse(raw);
            }
        });
        return data;
    },

    importData(jsonStr) {
        try {
            const data = JSON.parse(jsonStr);
            Object.entries(data).forEach(([key, value]) => {
                localStorage.setItem(key, JSON.stringify(value));
            });
            return true;
        } catch {
            return false;
        }
    }
};

export { Storage, safeGet, safeSet };
