import Link from 'next/link';
import { ACTIONS, API_OVERVIEW } from '@/lib/agent-api';

export const metadata = { title: '接口说明 · StoryDate 制作台' };

export default function AgentsPage() {
  const steps = [...new Set(ACTIONS.map((a) => a.step))];
  return (
    <main className="mx-auto w-full max-w-4xl px-4 pb-24 pt-10 md:px-6">
      <Link href="/" className="btn btn-ghost btn-sm -ml-2">← 全部故事</Link>
      <h1 className="page-title mt-4">给 agent 的接口说明</h1>
      <p className="mt-2 text-sm text-sub">
        把这个页面的地址发给你的 agent 就行。机器可读版本：<code className="rounded bg-white px-1.5 py-0.5 text-ink ring-1 ring-line">GET /api</code>，
        可选值：<code className="rounded bg-white px-1.5 py-0.5 text-ink ring-1 ring-line">GET /api/catalog</code>。{API_OVERVIEW.auth}。
      </p>

      <section className="card mt-6">
        <div className="card-title">规则</div>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6 text-sub">
          {API_OVERVIEW.rules.map((r) => <li key={r}>{r}</li>)}
        </ul>
      </section>

      <section className="card mt-4">
        <div className="card-title">接口</div>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {API_OVERVIEW.endpoints.map((e) => (
              <tr key={e.method + e.path} className="border-t border-line first:border-0">
                <td className="w-20 py-2 font-mono text-xs font-semibold text-accent-ink">{e.method}</td>
                <td className="py-2 pr-4 font-mono text-xs">{e.path}</td>
                <td className="py-2 text-sub">{e.desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card mt-4">
        <div className="card-title">操作（POST /api/projects/{'{id}'}/action）</div>
        <pre className="verbatim mt-3">{`curl -X POST https://<域名>/api/projects/<id>/action \\
  -H 'Content-Type: application/json' \\
  -d '{"type":"updateCharacter","id":"<角色id>","appearance":"二十五岁女性，鹅蛋脸……"}'`}</pre>
        {steps.map((s) => (
          <div key={s} className="mt-5">
            <div className="text-sm font-semibold">{s}</div>
            <div className="mt-2 divide-y divide-line rounded-lg ring-1 ring-line">
              {ACTIONS.filter((a) => a.step === s).map((a) => (
                <div key={a.type} className="grid gap-1 px-3 py-2 text-sm md:grid-cols-[200px_1fr]">
                  <div className="font-mono text-xs font-semibold">
                    {a.type} {a.paid && <span className="badge badge-accent ml-1">付费</span>}
                    {a.params && <div className="mt-0.5 font-normal text-faint">{a.params}</div>}
                  </div>
                  <div className="text-sub">{a.desc}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
