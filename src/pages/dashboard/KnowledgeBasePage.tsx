import { useState } from 'react';
import { Book, Plus, FileText, Upload, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function KnowledgeBasePage() {
  const [documents] = useState([
    { id: '1', title: 'Return Policy', type: 'Text', lastUpdated: 'Oct 15, 2026', status: 'Indexed' },
    { id: '2', title: 'Shipping Rates & Zones', type: 'Document', lastUpdated: 'Oct 20, 2026', status: 'Indexed' },
    { id: '3', title: 'Product Sizing Guide', type: 'Text', lastUpdated: 'Oct 22, 2026', status: 'Indexed' },
    { id: '4', title: 'Brand Voice Guidelines', type: 'PDF', lastUpdated: 'Oct 24, 2026', status: 'Processing' },
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Knowledge Base</h1>
          <p className="text-sm text-zinc-500 mt-1">Train your AI workforce with business-specific information.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2">
            <Upload className="w-4 h-4" /> Upload PDF
          </Button>
          <Button className="gap-2">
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

      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row gap-4 justify-between items-center bg-zinc-50/50">
          <div className="relative w-full sm:w-72">
            <Input className="bg-white" placeholder="Search knowledge base..." />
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
              {documents.map((doc) => (
                <tr key={doc.id} className="bg-white hover:bg-zinc-50 transition-colors">
                  <td className="px-6 py-4 font-medium text-zinc-900 flex items-center gap-3">
                    <FileText className="w-4 h-4 text-zinc-400" />
                    {doc.title}
                  </td>
                  <td className="px-6 py-4 text-zinc-500">{doc.type}</td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium
                      ${doc.status === 'Indexed' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>
                      {doc.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-zinc-500">{doc.lastUpdated}</td>
                  <td className="px-6 py-4 text-right">
                    <button className="text-zinc-400 hover:text-zinc-900">
                      <MoreHorizontal className="w-5 h-5" />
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
