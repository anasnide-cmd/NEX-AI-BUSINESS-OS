import { collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from './firestore';

export type KnowledgeDocType = 'Text' | 'PDF' | 'File';

export interface KnowledgeDocument {
  id: string;
  businessId: string;
  userId: string;
  title: string;
  content: string;
  type: KnowledgeDocType;
  status: 'Indexed';
  sizeChars: number;
  updatedAt?: any;
  createdAt?: any;
}

// Firestore documents are capped at 1 MB, so very long uploads are trimmed.
export const MAX_KNOWLEDGE_CHARS = 200_000;
// How much knowledge text is sent to the AI with each request.
const MAX_AI_CONTEXT_CHARS = 30_000;

export async function fetchKnowledgeDocuments(businessId: string, userId: string): Promise<KnowledgeDocument[]> {
  const q = query(
    collection(db, 'knowledge_documents'),
    where('businessId', '==', businessId),
    where('userId', '==', userId)
  );
  const snap = await getDocs(q);
  const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as KnowledgeDocument));
  return docs.sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
}

export async function addKnowledgeDocument(
  businessId: string,
  userId: string,
  data: { title: string; content: string; type: KnowledgeDocType }
): Promise<string> {
  const content = data.content.slice(0, MAX_KNOWLEDGE_CHARS);
  const ref = await addDoc(collection(db, 'knowledge_documents'), {
    businessId,
    userId,
    title: data.title.trim().slice(0, 200),
    content,
    type: data.type,
    status: 'Indexed',
    sizeChars: content.length,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  return ref.id;
}

export async function updateKnowledgeDocument(id: string, data: { title: string; content: string }): Promise<void> {
  const content = data.content.slice(0, MAX_KNOWLEDGE_CHARS);
  await updateDoc(doc(db, 'knowledge_documents', id), {
    title: data.title.trim().slice(0, 200),
    content,
    sizeChars: content.length,
    updatedAt: serverTimestamp()
  });
}

export async function deleteKnowledgeDocument(id: string): Promise<void> {
  await deleteDoc(doc(db, 'knowledge_documents', id));
}

/**
 * Reads an uploaded file as plain text. PDFs are parsed in the browser with pdf.js;
 * text-like files (.txt, .md, .csv, .json) are read directly.
 */
export async function extractTextFromFile(file: File): Promise<{ text: string; type: KnowledgeDocType }> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    return { text: await file.text(), type: 'File' };
  }

  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map((item: any) => ('str' in item ? item.str : '')).join(' '));
    if (pages.join('\n').length > MAX_KNOWLEDGE_CHARS) break;
  }
  return { text: pages.join('\n\n').trim(), type: 'PDF' };
}

/**
 * The business's knowledge, trimmed to fit in an AI request. Never throws: if it can't be
 * loaded, the AI simply answers without it.
 */
export async function loadKnowledgeForAi(businessId?: string, userId?: string): Promise<Array<{ title: string; content: string }>> {
  if (!businessId || !userId) return [];
  try {
    const docs = await fetchKnowledgeDocuments(businessId, userId);
    const out: Array<{ title: string; content: string }> = [];
    let budget = MAX_AI_CONTEXT_CHARS;
    for (const d of docs) {
      if (budget <= 0) break;
      const content = (d.content || '').slice(0, budget);
      out.push({ title: d.title, content });
      budget -= content.length;
    }
    return out;
  } catch (err) {
    console.warn('Could not load knowledge base for AI context:', err);
    return [];
  }
}
