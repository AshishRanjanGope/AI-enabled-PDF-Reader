import re
import logging
from typing import List, Dict, Any, Optional, AsyncGenerator
from pydantic import BaseModel
from openai import AsyncOpenAI

from app.core.config import settings
from app.rag.vector_store import SearchResult

logger = logging.getLogger(__name__)

def direct_answer(text: str) -> str:
    """Strip a generic opening only at the start, leaving quotes and citations intact."""
    body = re.sub(
        r"^\s*(?:based on|according to) (?:the |your )?(?:provided |uploaded )?"
        r"(?:document|pdf|text|excerpts?|context)\s*[,:]\s*",
        "", text, count=1, flags=re.IGNORECASE,
    )
    if not body or body == text:
        return text
    return re.sub(r"^(a|an|the|it|this|there|you|we)\b", lambda m: m[0].capitalize(), body)


class Citation(BaseModel):
    page_number: int
    snippet: str
    relevance: float
    section_title: Optional[str] = None

class RAGResponse(BaseModel):
    answer: str
    citations: List[Citation]
    grounded: bool = True

class RAGEngine:
    """
    RAG generation engine that synthesizes answers strictly grounded in document context,
    formats citations with exact page numbers, and supports streaming responses.
    """

    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY
        self.client = (
            AsyncOpenAI(api_key=self.api_key, base_url=settings.OPENAI_BASE_URL)
            if self.api_key
            else None
        )
        self.model = settings.OPENAI_CHAT_MODEL

    def build_context(self, search_results: List[SearchResult]) -> str:
        context_parts = []
        for i, res in enumerate(search_results, 1):
            sec = f" (Section: {res.section_title})" if res.section_title else ""
            context_parts.append(f"--- [Page {res.page_number}]{sec} ---\n{res.content}")
        return "\n\n".join(context_parts)

    def extract_citations(self, search_results: List[SearchResult], answer_text: str) -> List[Citation]:
        """
        Extracts citations for pages referenced in the answer text,
        or ranks the top retrieved chunks if implicit.
        """
        citations: List[Citation] = []
        cited_pages = set()

        # Find explicit page citations like [Page 3] or Page 3
        page_matches = re.findall(r"(?:\[Page\s*(\d+)\]|\bPage\s*(\d+)\b)", answer_text, re.IGNORECASE)
        for m in page_matches:
            p_num = int(m[0] or m[1])
            cited_pages.add(p_num)

        # Map to search results
        for res in search_results:
            is_explicit = res.page_number in cited_pages
            if is_explicit or len(citations) < 2:
                # Truncate snippet
                snippet = res.content[:180].replace("\n", " ").strip() + "..."
                citations.append(
                    Citation(
                        page_number=res.page_number,
                        snippet=snippet,
                        relevance=round(res.score, 2),
                        section_title=res.section_title
                    )
                )

        return citations

    async def generate_answer(
        self,
        query: str,
        search_results: List[SearchResult],
        conversation_history: Optional[List[Dict[str, str]]] = None
    ) -> RAGResponse:
        """
        Generates grounded answer with citations.
        """
        if not search_results:
            return RAGResponse(
                answer="No relevant sections found in this document to answer your question.",
                citations=[],
                grounded=False
            )

        context_str = self.build_context(search_results)

        if self.client:
            try:
                system_prompt = (
                    "You are a helpful, rigorous study assistant and PDF reader companion. "
                    "Answer the user's question accurately and exclusively using the provided document excerpts.\n\n"
                    "RULES:\n"
                    "1. Always cite source pages using [Page X] whenever presenting facts or calculations.\n"
                    "2. Format mathematical equations with KaTeX syntax: $...$ for inline and $$...$$ for display equations.\n"
                    "3. If the provided context does not contain sufficient information to answer the question, clearly state that the document does not mention it.\n"
                    "4. Start with the answer itself. For a term, give its definition first. "
                    "Skip introductory phrases such as 'Based on the provided document' or "
                    "'According to the PDF'. Keep answers concise and precise."
                )

                messages = [{"role": "system", "content": system_prompt}]
                if conversation_history:
                    messages.extend(conversation_history[-4:])
                
                user_msg = f"Document Context:\n{context_str}\n\nUser Question: {query}"
                messages.append({"role": "user", "content": user_msg})

                response = await self.client.chat.completions.create(
                    model=self.model,
                    messages=messages,
                    temperature=0.2
                )

                raw_answer = direct_answer(response.choices[0].message.content or "")
                citations = self.extract_citations(search_results, raw_answer)
                return RAGResponse(answer=raw_answer, citations=citations, grounded=True)
            except Exception as e:
                logger.warning(f"OpenAI RAG generation failed: {e}. Falling back to domain-aware synthesis.")
                fallback_res = self._synthesize_fallback(query, search_results)
                error_str = str(e)
                if "429" in error_str or "credits" in error_str.lower():
                    notice = (
                        "> ⚠️ **Live OpenAI Account Alert (429 - Insufficient Credits):**\n"
                        "> The backend connected to your live OpenAI account, but OpenAI returned:\n"
                        f"> *\"{error_str[:150]}...\"*\n>\n"
                        "> **How to resolve:**\n"
                        "> 1. Add credits to your OpenAI account at [platform.openai.com/billing](https://platform.openai.com/settings/organization/billing), OR\n"
                        "> 2. Switch to free Google Gemini or Groq in `.env` by setting `OPENAI_BASE_URL`.\n\n"
                        "---\n\n"
                    )
                    fallback_res.answer = notice + fallback_res.answer
                elif "401" in error_str or "auth" in error_str.lower() or "invalid api key" in error_str.lower():
                    notice = (
                        "> ⚠️ **Live OpenAI Authentication Error (401 - Invalid API Key):**\n"
                        "> The `OPENAI_API_KEY` provided in `.env` was rejected by OpenAI. Please check your key.\n\n"
                        "---\n\n"
                    )
                    fallback_res.answer = notice + fallback_res.answer
                return fallback_res

        # Offline / Fallback answer synthesis
        return self._synthesize_fallback(query, search_results)

    def _synthesize_fallback(self, query: str, search_results: List[SearchResult]) -> RAGResponse:
        """
        Local grounded synthesis without external API dependencies.
        Extracts key sentences matching the query terms and attributes them with [Page X] citations.
        """
        top_chunk = search_results[0]
        query_words = set(w.lower() for w in re.findall(r"\b\w{3,}\b", query))

        # Extract sentences from top chunks
        relevant_sentences = []
        for r in search_results:
            sentences = re.split(r"(?<=[.!?])\s+", r.content)
            for s in sentences:
                s_words = set(w.lower() for w in re.findall(r"\b\w{3,}\b", s))
                overlap = len(query_words.intersection(s_words))
                if overlap > 0:
                    relevant_sentences.append((overlap, r.page_number, s.strip()))

        relevant_sentences.sort(key=lambda x: x[0], reverse=True)

        if relevant_sentences:
            answer = " ".join(
                f"{sentence} [Page {page}]" for _, page, sentence in relevant_sentences[:3]
            )
        else:
            excerpt = top_chunk.content[:400].strip()
            if len(top_chunk.content) > 400:
                excerpt += "..."
            answer = f"{excerpt} [Page {top_chunk.page_number}]"

        answer = direct_answer(answer)
        citations = self.extract_citations(search_results, answer)
        return RAGResponse(answer=answer, citations=citations, grounded=True)

rag_engine = RAGEngine()
