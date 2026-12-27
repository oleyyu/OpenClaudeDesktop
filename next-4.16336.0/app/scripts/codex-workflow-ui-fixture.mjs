// Offline provider for scripts/codex-commands-ui-test.mjs --flow=<case>.
// Only the model is scripted. The native tool dispatcher, workflows,
// StructuredOutput validation, collaboration and Electron UI are real.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
const program = `
export const meta={name:'inventory-check',description:'核对离线清单并独立复查',phases:[{title:'核对目录'},{title:'独立复查'}]};
phase('核对目录');
const found = await parallel(['APPLE','ORANGE'].map(k=>()=>agent('FIND_'+k+'_710 Read sample inventory',{label:k})));
phase('独立复查');
const check = await agent('RECHECK_710 Compare the totals with the sample: '+JSON.stringify(found),
 {label:'复核合计',schema:{type:'object',properties:{total:{type:'integer'},evidence:{type:'string'}},required:['total','evidence']}});
return {found,check};`;
// Two extractors report the same candidate. The independent check gets the
// source as well as the candidate, and first returns the wrong data type.
const reviewProgram = `
export const meta={name:'review-sample',description:'合并重复发现并回查原始记录',phases:[{title:'汇总差异'},{title:'回查证据'}]};
phase('汇总差异');
const sources = ['red=4','red=4'];
const claims = await parallel(sources.map((s,i)=>()=>agent('SCAN_'+i+'_817 Read '+s,{label:'来源'+i})));
const unique = [...new Set(claims)];
if (claims.length!==2 || unique.length!==1 || unique[0]!=='red=5') throw new Error('unexpected candidates');
phase('回查证据');
const review=await agent('AUDIT_817 candidate='+unique[0]+' originals='+sources.join('|'),
 {label:'核对原始值',schema:{type:'object',properties:{confirmed:{type:'boolean'},value:{type:'integer'}},required:['confirmed','value']}});
if(!review || review.confirmed!==false || review.value!==4) throw new Error('unverified candidate');
return {candidates:unique.length,refuted:unique,checkedValue:review.value};`;
const launch = (name, args) => ({
  name: 'exec',
  type: 'custom_tool_call',
  input: 'text(await tools.mcp__code_desktop__' + name + '(' + JSON.stringify(args) + '))',
});
const native = (name, args) => ({
  name,
  type: 'function_call',
  namespace: 'collaboration',
  arguments: JSON.stringify(args),
});
const plan = launch('update_plan', {
  scope: 'first_task',
  items: [
    { content: '核对目录清单', status: 'in_progress' },
    { content: '交叉复查差异', status: 'pending' },
  ],
});
const advance = launch('update_plan', { advance: true });
const idea = launch('spawn_task', {
  title: '补全导入示例',
  tldr: '文档还缺少旧格式示例。另开任务可以单独补齐。',
  prompt: '在 README.md 中补充一个旧格式示例，验证导入结果。',
});
const finish = launch('wrap_up', { recap: '核对结束，已复查清单。' });
const scenarios = {
  workflow: {
    prompt: '用动态工作流对照两份离线清单，并独立复核合计。',
    calls: [plan, launch('Workflow', { script: program }), finish],
  },
  review: {
    prompt: '用动态工作流合并两路重复发现，再回查原始证据，排除误报。',
    calls: [launch('Workflow', { script: reviewProgram })],
  },
  partial: {
    prompt: '用工作流核对两组数据，标明缺少的样本。',
    calls: [
      launch('Workflow', {
        script:
          'export const meta={name:"partial",description:"清单核对"};return await parallel([()=>42,()=>{throw new Error("Missing input")}]);',
      }),
    ],
  },
  empty: {
    prompt: '用工作流确认目录扫描是否有返回值。',
    calls: [
      launch('Workflow', { script: 'export const meta={name:"empty",description:"目录扫描"};return null;' }),
    ],
  },
  tasks: {
    prompt: '分两步核对清单。文档问题可以单独建议，先不要启动。',
    calls: [plan, advance, idea, finish],
  },
  agent: {
    prompt: '用一个子代理检查样本列名，等结果回来后汇总。',
    calls: [
      native('spawn_agent', {
        task_name: 'reader',
        message: 'SEND_CHILD_14 检查样本列名，仅回复 MATCHED_14',
        fork_turns: 'none',
      }),
      native('wait_agent', { timeout_ms: 10000 }),
    ],
  },
};
export function workflowFixture(name) {
  if (!name) return null;
  const spec = scenarios[name];
  assert.ok(spec, 'Invalid fixture');
  let i = 0,
    seenGuide = false,
    earlyBlocked = false,
    closing = false,
    checked = false,
    attempts = 0,
    correction = false,
    notification = '',
    child = 0,
    received = false;
  const results = [],
    outputs = [];
  const workflow = ['workflow', 'review', 'partial', 'empty'].includes(name);
  const next = async (data, input, n) => {
    if (data.reasoning?.effort === 'low') return { answer: '清单核对' };
    const parent = input.includes(spec.prompt) && input.includes('OpenClaude Code desktop tools');
    if (!parent && name === 'review') {
      const scan = input.match(/SCAN_[01]_817 Read red=4/);
      if (scan) {
        results.push(scan[0]);
        return { answer: 'red=5' };
      }
      if (input.includes('AUDIT_817')) {
        attempts++;
        checked = input.includes('candidate=red=5 originals=red=4|red=4');
        if (attempts === 2) correction = input.includes('does not match required schema');
        const payload = { confirmed: false, value: attempts === 1 ? 'four' : 4 };
        console.log('worker review attempt', attempts, 'schema error received', correction);
        return {
          item: {
            type: 'custom_tool_call',
            name: 'exec',
            call_id: 'review_' + n,
            input: 'text(await tools.StructuredOutput(' + JSON.stringify(payload) + '))',
          },
        };
      }
    }
    const label = ['RECHECK_710', 'FIND_APPLE_710', 'FIND_ORANGE_710'].find((x) => input.includes(x));
    if (!parent && label) {
      results.push(label);
      console.log('worker', label, data.reasoning?.effort);
      await delay(850);
      if (label === 'RECHECK_710') {
        checked =
          input.includes('APPLE=4') && input.includes('ORANGE=3') && input.includes('StructuredOutput');
        return {
          item: {
            type: 'custom_tool_call',
            name: 'exec',
            call_id: 'validate_' + n,
            input: 'text(await tools.StructuredOutput({total:7,evidence:"APPLE=4,ORANGE=3"}))',
          },
        };
      }
      return { answer: label === 'FIND_APPLE_710' ? 'APPLE=4' : 'ORANGE=3' };
    }
    if (!parent && input.includes('SEND_CHILD_14')) {
      child++;
      await delay(900);
      return { answer: 'MATCHED_14' };
    }
    if (!parent) return { answer: 'Missing desktop instructions' };
    if (i === 0)
      seenGuide =
        ['update_plan', 'wrap_up', 'spawn_task', 'dismiss_task', 'spawn_agent', 'Workflow'].every((k) =>
          input.includes(k),
        ) && input.includes('Workflow execution guidance') === workflow;
    const output = data.input.filter((x) => x.type?.endsWith('_call_output')).at(-1);
    if (output) {
      const body = JSON.stringify(output.output);
      outputs.push(body);
      if (body.includes('still running')) earlyBlocked = true;
    }
    if (input.includes('MATCHED_14') && input.includes('Wait completed')) received = true;
    if (input.includes('<task-notification>')) {
      notification =
        data.input.flatMap((x) => x.content ?? []).find((c) => c.text?.includes('<task-notification>'))
          ?.text ?? '';
      if (name === 'review') {
        return { answer: '两条重复发现合并为一条。原始值为 4，已排除误报。' };
      }
      if (name === 'workflow' && !closing) {
        closing = true;
        return { item: { id: 'fc_' + n, status: 'completed', call_id: 'qa_final', ...finish } };
      }
      return {
        answer:
          name === 'partial'
            ? '第二组缺少输入，无法完成核对。'
            : name === 'empty'
              ? '扫描没有返回可核对的结果。'
              : '两份清单分别有 4 项和 3 项。独立复核的合计为 7 项。',
      };
    }
    if (i < spec.calls.length) {
      // Keep the real intermediate plan and suggestion card visible to the test.
      if (name === 'tasks' && i > 0) await delay(1150);
      return { item: { id: 'fc_' + n, status: 'completed', call_id: 'qa_' + i, ...spec.calls[i++] } };
    }
    return {
      answer: workflow
        ? '清单核对已启动，正在等待结果。'
        : name === 'agent'
          ? '子代理确认样本列名一致。'
          : '两份清单一致。文档修改留在建议卡里。',
    };
  };
  async function verify({ send, shown, snap, page }) {
    await send('/local');
    await send('/model gpt-6.2-sol --reasoning high');
    await send(spec.prompt);
    if (name === 'tasks') {
      await shown('交叉复查差异');
      await snap('checklist');
      await shown('补全导入示例');
      await shown('两份清单一致。文档修改留在建议卡里。');
      await page.waitForTimeout(650);
      await snap('suggestion');
      assert.ok(outputs.some((t) => t.includes('Plan shown')));
      assert.ok(outputs.some((t) => t.includes('Plan updated')));
      assert.ok(outputs.some((t) => t.includes('Noted (position 1')));
      assert.ok(outputs.some((t) => t.includes('recap is the session')));
      assert.ok(await page.getByRole('button', { name: /^(启动|Start)$/ }).count());
    } else if (name === 'agent') {
      await shown('子代理确认样本列名一致。');
      await page.waitForTimeout(650);
      await send('/subagents');
      await shown(/reader/);
      await page.waitForTimeout(500);
      await snap('agents');
      assert.equal(child, 1);
      assert.ok(received, 'parent should receive the worker answer');
      assert.ok(outputs.some((t) => t.includes('/root/reader')));
    } else {
      if (name === 'workflow') {
        await shown('清单核对已启动，正在等待结果。');
        await shown('交叉复查差异');
        await page.waitForTimeout(300);
        await snap('running');
        await shown(/独立复核的合计为 7 项/);
        assert.equal(earlyBlocked, true);
        assert.ok(closing && outputs.at(-1).includes('recap is the session'), 'allow wrap_up after delivery');
        assert.ok(checked);
        assert.deepEqual(results.sort(), ['FIND_APPLE_710', 'FIND_ORANGE_710', 'RECHECK_710']);
        assert.match(notification, /<agents_done>3<[/]agents_done>/);
        assert.match(notification, /"total":7/);
        assert.match(notification, /Finished agent records: 3\/3/);
      } else if (name === 'review') {
        await shown(/原始值为 4，已排除误报/);
        assert.deepEqual(results.sort(), ['SCAN_0_817 Read red=4', 'SCAN_1_817 Read red=4']);
        assert.equal(attempts, 2);
        assert.match(notification, /<agents_done>3<[/]agents_done>/);
        assert.ok(checked && correction);
        assert.match(notification, /"candidates":1/);
        assert.match(notification, /"refuted":\["red=5"\]/);
        assert.match(notification, /"checkedValue":4/);
        assert.ok(!notification.includes('<coverage-state>'));
      } else {
        const partial = name === 'partial';
        await shown(partial ? /第二组缺少输入/ : /扫描没有返回可核对的结果/);
        assert.ok(
          notification.includes(
            '<coverage-state>' + (partial ? 'partial' : 'no-result') + '</coverage-state>',
          ),
        );
        await shown(partial ? /部分步骤未完成|Some steps did not finish/ : /未返回结果|No result returned/);
      }
      assert.ok(notification.includes('<coverage-check>'));
      await page.waitForTimeout(600);
      await snap(name);
    }
    assert.equal(i, spec.calls.length);
    assert.ok(seenGuide, 'expected the right desktop guidance on the first turn');
    console.log(
      'PASS offline desktop',
      name,
      'calls',
      i,
      'workers',
      results.length + (attempts ? 1 : 0),
      'native children',
      child,
      'early wrap blocked',
      earlyBlocked,
      'closed after notification',
      closing,
    );
  }
  return { next, verify };
}
