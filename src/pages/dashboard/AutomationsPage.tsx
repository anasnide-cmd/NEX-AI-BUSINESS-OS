import { useState } from 'react';
import { Workflow, Plus, Play, Pause, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function AutomationsPage() {
  const [workflows] = useState([
    { id: '1', name: 'New Customer Welcome', trigger: 'New Customer', action: 'Send Email', status: 'Active', runs: 124 },
    { id: '2', name: 'Low Inventory Alert', trigger: 'Stock < 5', action: 'Notify Owner', status: 'Active', runs: 3 },
    { id: '3', name: 'VIP Customer Tagging', trigger: 'Spent > $500', action: 'Add Tag "VIP"', status: 'Paused', runs: 12 },
    { id: '4', name: 'Abandoned Cart Recovery', trigger: 'Cart Idle 24h', action: 'Send Discount', status: 'Active', runs: 45 },
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Automations</h1>
          <p className="text-sm text-zinc-500 mt-1">Build workflows to automate your business operations.</p>
        </div>
        <Button className="gap-2">
          <Plus className="w-4 h-4" /> Create Workflow
        </Button>
      </div>

      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row gap-4 justify-between items-center bg-zinc-50/50">
          <div className="relative w-full sm:w-72">
            <Input className="bg-white" placeholder="Search automations..." />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-zinc-500 uppercase bg-zinc-50 border-b border-zinc-200">
              <tr>
                <th className="px-6 py-4 font-medium">Workflow Name</th>
                <th className="px-6 py-4 font-medium">Trigger → Action</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium">Total Runs</th>
                <th className="px-6 py-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {workflows.map((workflow) => (
                <tr key={workflow.id} className="bg-white hover:bg-zinc-50 transition-colors">
                  <td className="px-6 py-4 font-medium text-zinc-900 flex items-center gap-3">
                    <Workflow className="w-4 h-4 text-zinc-400" />
                    {workflow.name}
                  </td>
                  <td className="px-6 py-4 text-zinc-600">
                    <span className="bg-zinc-100 px-2 py-1 rounded text-xs">{workflow.trigger}</span>
                    <span className="mx-2 text-zinc-300">→</span>
                    <span className="bg-blue-50 text-blue-700 px-2 py-1 rounded text-xs">{workflow.action}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium
                      ${workflow.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-700'}`}>
                      {workflow.status === 'Active' ? <Play className="w-3 h-3 mr-1" /> : <Pause className="w-3 h-3 mr-1" />}
                      {workflow.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-zinc-500">{workflow.runs}</td>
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
