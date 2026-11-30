import { describe, expect, it } from 'vitest';
import { DEFAULT_RAG_TEMPLATE, templateForRag } from './logic/assistantFormSubmit.js';

describe('templateForRag', () => {
	it('gives an empty or bare template the default RAG template', () => {
		expect(templateForRag('', 'simple_rag')).toBe(DEFAULT_RAG_TEMPLATE);
		expect(templateForRag('  {user_input} ', 'single_file_rag')).toBe(DEFAULT_RAG_TEMPLATE);
	});
	it('keeps a written template and puts the context before it', () => {
		expect(templateForRag('Answer briefly: {user_input}', 'simple_rag')).toBe('Context:\n{context}\n\nAnswer briefly: {user_input}');
	});
	it('leaves templates alone when nothing is needed', () => {
		expect(templateForRag('Use {context} for {user_input}', 'simple_rag')).toBe('Use {context} for {user_input}');
		expect(templateForRag('{user_input}', 'no_rag')).toBe('{user_input}');
		expect(templateForRag('', 'rubric_rag')).toBe('');
		expect(templateForRag('', 'simple_rag', 'custom_processor')).toBe('');
	});
});
