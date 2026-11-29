import React, { useEffect, useRef, useState } from 'react';
import { Book, Plus, FileText, Upload, Pencil, Trash2, X, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  KnowledgeDocument,
  KnowledgeDocType,
  MAX_KNOWLEDGE_CHARS,
  fetchKnowledgeDocuments,
  addKnowledgeDocument,
  updateKnowledgeDocument,
  deleteKnowledgeDocument,
  extractTextFromFile
} from '@/services/knowledge';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function formatDate(value: any): string {
  const date = value?.toDate?.() ?? (value ? new Date(value) : null);
  return date && !isNaN(date.getTime())
    ? date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Just now';
}

export default function KnowledgeBasePage() {
  const { user, business } = useAuth();
  const { toastSuccess, toastError, confirm } = useToast();
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Add / edit modal
  const [editor, setEditor] = useState<{ id?: string; title: string; content: string; type: KnowledgeDocType } | null>(null);
  const [saving, setSaving] = useState(false);

  const loadDocuments = async () => {
    if (!business?.id || !user) {
      setLoading(false);
      return;
    }
    try {
      setDocuments(await fetchKnowledgeDocuments(business.id, user.uid));
    } catch (err) {
      console.error('Error loading knowledge base:', err);
      toastError('Could not load knowledge base', 'Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, [business?.id, user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor || !business?.id || !user) return;
    if (!editor.title.trim() || !editor.content.trim()) {
      toastError('Missing details', 'Add a title and some content.');
      return;
    }
    setSaving(true);
    try {
      if (editor.id) {
        await updateKnowledgeDocument(editor.id, { title: editor.title, content: editor.content });
        toastSuccess('Document updated', 'Your AI agents will use the new version.');
      } else {
        await addKnowledgeDocument(business.id, user.uid, editor);
        toastSuccess('Document added', 'Your AI agents can now use it.');
      }
      setEditor(null);
      await loadDocuments();
    } catch (err) {
      console.error('Error saving knowledge document:', err);
      toastError('Could not save document', 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !business?.id || !user) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      toastError('File too large', 'Please upload a file under 10 MB.');
      return;
    }
    setUploading(true);
    try {
      const { text, type } = await extractTextFromFile(file);
      if (!text.trim()) {
        toastError('No text found', 'This file has no readable text. Scanned PDFs need to be converted to text first.');
        return;
      }
      await addKnowledgeDocument(business.id, user.uid, {
        title: file.name.replace(/\.[^.]+$/, ''),
        content: text,
        type
      });
      toastSuccess(
        'File added',
        text.length > MAX_KNOWLEDGE_CHARS ? 'The file was long, so only the first part was kept.' : `${file.name} is now part of your Business Brain.`
      );
      await loadDocuments();
    } catch (err) {
      console.error('Error uploading knowledge file:', err);
      toastError('Could not read file', 'Please upload a PDF, TXT, MD, CSV or JSON file.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = (docItem: KnowledgeDocument) => {
    confirm({
      title: 'Delete document?',
      description: `"${docItem.title}" will be removed and your AI agents will stop using it.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteKnowledgeDocument(docItem.id);
          setDocuments(prev => prev.filter(d => d.id !== docItem.id));
          toastSuccess('Document deleted');
        } catch (err) {
          console.error('Error deleting knowledge document:', err);
          toastError('Could not delete document', 'Please try again.');
        }
      }
    });
  };

  const filteredDocuments = documents.filter(d =>
    d.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    d.content?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Knowledge Base</h1>
          <p className="text-sm text-zinc-500 mt-1">Train your AI workforce with business-specific information.</p>
        </div>
        <div className="flex gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md,.csv,.json,application/pdf,text/plain,text/markdown,text/csv,application/json"
            className="hidden"
            onChange={handleFileChosen}
          />
          <Button variant="outline" className="gap-2" disabled={uploading} onClick={() => fileInputRef.current?.click()}>
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {uploading ? 'Reading file...' : 'Upload PDF'}
          </Button>
          <Button className="gap-2" onClick={() => setEditor({ title: '', content: '', type: 'Text' })}>
            <Plus className="w-4 h-4" /> Add Text
          </Button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6 mb-8">
        <div className="bg-emerald-50 border border-emerald-100 p-6 rounded-xl">
          <Book className="w-6 h-6 text-emerald-600 mb-2" />
          <h3 className="font-semibold text-zinc-900 mb-1">Business Brain</h3>
          <p className="text-sm text-emerald-800">Your AI agents use these documents to accurately answer customer queries.</p>
        </div>
      </div>

      {editor && (
        <div className="fixed inset-0 z-50 bg-zinc-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-zinc-200 rounded-xl shadow-lg w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-zinc-100">
              <h2 className="font-semibold text-zinc-900">{editor.id ? 'Edit Document' : 'Add Text Document'}</h2>
              <button aria-label="Close" onClick={() => setEditor(null)} className="text-zinc-400 hover:text-zinc-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Title *</label>
                <Input required value={editor.title} onChange={e => setEditor({ ...editor, title: e.target.value })} placeholder="e.g. Return Policy" />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-700 mb-1">Content *</label>
                <textarea
                  required
                  rows={12}
                  maxLength={MAX_KNOWLEDGE_CHARS}
                  value={editor.content}
                  onChange={e => setEditor({ ...editor, content: e.target.value })}
                  placeholder="Write the policy, FAQ or product details your AI agents should know..."
                  className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950"
                />
                <p className="text-xs text-zinc-400 mt-1">{editor.content.length.toLocaleString()} characters</p>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setEditor(null)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Document'}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row gap-4 justify-between items-center bg-zinc-50/50">
          <div className="relative w-full sm:w-72">
            <Input className="bg-white" placeholder="Search knowledge base..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-zinc-500 uppercase bg-zinc-50 border-b border-zinc-200">
              <tr>
                <th className="px-6 py-4 font-medium">Document Title</th>
                <th className="px-6 py-4 font-medium">Type</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium">Last Updated</th>
                <th className="px-6 py-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {loading ? (
                <tr><td colSpan={5} className="px-6 py-10 text-center text-zinc-500">Loading documents...</td></tr>
              ) : filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-zinc-500">
                    {documents.length === 0
                      ? 'No documents yet. Add your return policy, shipping rates or FAQs so your AI agents can answer accurately.'
                      : 'No documents match your search.'}
                  </td>
                </tr>
              ) : filteredDocuments.map((docItem) => (
                <tr key={docItem.id} className="bg-white hover:bg-zinc-50 transition-colors">
                  <td className="px-6 py-4 font-medium text-zinc-900 flex items-center gap-3">
                    <FileText className="w-4 h-4 text-zinc-400" />
                    {docItem.title}
                  </td>
                  <td className="px-6 py-4 text-zinc-500">{docItem.type}</td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700">
                      {docItem.status || 'Indexed'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-zinc-500">{formatDate(docItem.updatedAt)}</td>
                  <td className="px-6 py-4 text-right whitespace-nowrap">
                    <button aria-label="Edit"
                      title="Edit"
                      className="text-zinc-400 hover:text-zinc-900 mr-3"
                      onClick={() => setEditor({ id: docItem.id, title: docItem.title, content: docItem.content, type: docItem.type })}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button aria-label="Delete" title="Delete" className="text-zinc-400 hover:text-red-600" onClick={() => handleDelete(docItem)}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
