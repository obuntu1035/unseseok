// netlify/functions/get-fortune.js
const OpenAI = require('openai');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const Anthropic = require('@anthropic-ai/sdk');

exports.handler = async (event, context) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };

    try {
        const { name, birthdate, birthtime, gender } = JSON.parse(event.body);
        const userInfo = `이름: ${name}, 생년월일: ${birthdate}, 태어난 시간: ${birthtime}, 성별: ${gender}`;

        if (!process.env.OPENAI_API_KEY || !process.env.GEMINI_API_KEY || !process.env.ANTHROPIC_API_KEY) {
            throw new Error('API Keys Missing');
        }

        const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

        // 병렬 호출 (GPT & Gemini)
        const gptPromise = openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [{ role: "user", content: `이 사람(${userInfo})의 오늘 재물운, 애정운, 건강운을 1줄씩 요약해줘.` }]
        });

        const geminiPromise = (async () => {
            const model = genAI.getGenerativeModel({ model: "gemini-pro" });
            const result = await model.generateContent(`이 사람(${userInfo})에게 필요한 행운의 아이템과 피해야 할 것을 알려줘.`);
            return result.response.text();
        })();

        const [gptResponse, geminiResponse] = await Promise.all([gptPromise, geminiPromise]);
        
        // 최종 조합 (Claude)
        const finalPrompt = `
            너는 '운세석' 앱의 점술가야.
            [GPT 분석]: ${gptResponse.choices[0].message.content}
            [Gemini 조언]: ${geminiResponse}
            
            위 내용을 종합해서 ${name}님에게 전할 따뜻하고 신비로운 운세 메시지를 500자 이내로 작성해줘.
            말투는 존댓말로 정중하게.
        `;

        const claudeResponse = await anthropic.messages.create({
            model: "claude-3-5-sonnet-20240620",
            max_tokens: 1000,
            messages: [{ role: "user", content: finalPrompt }]
        });

        return { statusCode: 200, body: JSON.stringify({ fortune: claudeResponse.content[0].text }) };

    } catch (error) {
        console.error(error);
        return { statusCode: 500, body: JSON.stringify({ error: "운세 분석 중 오류가 발생했습니다." }) };
    }
};