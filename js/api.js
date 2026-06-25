import { Storage } from './storage.js';
import { SYSTEM_PROMPT } from './system-prompt.js';

const ANTHROPIC_BASE = 'https://api.anthropic.com/v1/messages';

async function callClaude(messages, options = {}) {
    const apiKey = Storage.getApiKey();
    if (!apiKey) {
        throw new Error('请先在"我的"页面配置API Key');
    }

    const model = options.model || Storage.getModel();
    const maxTokens = options.maxTokens || 4096;
    const temperature = options.temperature ?? 0.7;

    const body = {
        model,
        max_tokens: maxTokens,
        temperature,
        system: SYSTEM_PROMPT,
        messages
    };

    if (options.stream !== false) {
        body.stream = true;
    }

    const res = await fetch(ANTHROPIC_BASE, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'anthropic-beta': 'prompt-caching-2024-07-31'
        },
        body: JSON.stringify(body)
    });

    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = err.error?.message || `API请求失败 (${res.status})`;
        throw new Error(msg);
    }

    if (body.stream) {
        return res;
    }

    const data = await res.json();
    return data.content[0]?.text || '';
}

async function* streamResponse(response) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const data = line.slice(6);
            if (data === '[DONE]') return;

            try {
                const parsed = JSON.parse(data);
                if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                    yield parsed.delta.text;
                }
            } catch {
                // skip unparseable
            }
        }
    }
}

async function askClaude(message, options = {}) {
    const history = Storage.getChatHistory();
    const messages = [];

    // build conversation context
    for (const msg of history) {
        messages.push({ role: msg.role, content: msg.content });
    }
    messages.push({ role: 'user', content: message });

    // trim to avoid token limit
    while (messages.length > 30) {
        messages.splice(0, 2);
    }

    return callClaude(messages, options);
}

async function generateQuestion(module) {
    const moduleMap = {
        'common_sense': '常识判断',
        'verbal': '言语理解与表达',
        'quantitative': '数量关系',
        'judgment': '判断推理',
        'data_analysis': '资料分析'
    };

    const moduleName = moduleMap[module] || '行测';
    const prompt = `请给我出一道${moduleName}的题目，要求：
1. 题目符合国考标准，有4个选项（A/B/C/D）
2. 题目有一定的难度和代表性
3. 出题后请不要直接给答案，等我的回答后再解析
4. 只出一道题，格式清晰

请出题：`;

    return askClaude(prompt, { temperature: 0.9 });
}

export { callClaude, askClaude, generateQuestion, streamResponse };
