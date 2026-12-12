// Six pages whose elements have known boxes. Each target carries the words a person would use to mean it.
const css = `*{box-sizing:border-box}body{margin:0;font:14px/1.4 -apple-system,"PingFang SC",sans-serif;background:#f6f5f0;color:#222}
button,.b{font:inherit;padding:6px 12px;border:1px solid #bbb;border-radius:6px;background:#fff;cursor:pointer}
.p{background:#2456d6;color:#fff;border-color:#2456d6}.row{display:flex;gap:8px;align-items:center;margin:8px 0}
h1{font-size:18px;margin:0 0 8px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:7px 8px;text-align:left}
.card{background:#fff;border:1px solid #ddd;border-radius:8px;padding:12px}.wrap{padding:20px 28px}.side{width:200px;background:#eceae2;padding:14px;height:800px}
.tb{display:flex;gap:4px;background:#e9e7df;padding:6px 10px;border-bottom:1px solid #ccc}.tb button{padding:3px 8px;font-size:12px}
a{color:#2456d6}input,select{font:inherit;padding:5px 8px;border:1px solid #bbb;border-radius:6px}`
const t = (id, text, cls = '') => `<button data-t="${id}" class="${cls}">${text}</button>`
export const PAGES = [
  { name: 'export', html: `<div class="wrap"><h1>导出设置</h1><p>把这一批报表导出成一份文件。格式与范围选好之后，用下面的一个按钮。</p>
    <div class="row">${t('draft','另存为草稿')}${t('preview','预览')}${t('page','只导出本页')}</div>
    <div class="row">${t('reset','重置')}${t('go','开始导出','p')}${t('close','关闭')}</div>
    <div class="row" style="margin-top:40px"><select data-t="fmt"><option>CSV</option></select><input data-t="name" value="报表-12月"><a href="#" data-t="help">导出遇到问题？</a></div></div>`,
    targets: { go: '开始导出的那个按钮', reset: '重置', preview: '预览按钮', help: '底下那个「导出遇到问题」的链接', fmt: '选格式的下拉框', page: '只导出本页', close: '关闭' } },
  { name: 'orders', html: `<div class="wrap"><h1>订单</h1><table><tr><th>单号</th><th>客户</th><th>金额</th><th>状态</th><th>操作</th></tr>
    ${[['A-1041','林夏','¥ 320','已发货'],['A-1042','周原','¥ 1,280','待付款'],['A-1043','Chen Yu','¥ 76','已退款'],['A-1044','何苗','¥ 540','待发货'],['A-1045','Rao','¥ 2,010','待付款'],['A-1046','苏禾','¥ 99','已发货']]
      .map((r,i)=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${t('view'+i,'查看')} ${t('refund'+i,'退款')} ${t('del'+i,'删除')}</td></tr>`).join('')}</table>
    <div class="row" style="justify-content:flex-end">${t('prev','上一页')}${t('next','下一页')}</div></div>`,
    targets: { refund1: '周原那一单的退款按钮', del3: '何苗那一行的删除', view5: '最后一行的查看', next: '下一页', refund4: 'A-1045 的退款', view0: '第一单的查看', del2: 'Chen Yu 那单的删除' } },
  { name: 'editor', html: `<div class="tb">${['文件','编辑','视图','插入','格式','工具','帮助'].map((x,i)=>t('m'+i,x)).join('')}</div>
    <div class="tb">${['撤销','重做','加粗','斜体','下划线','链接','图片','表格','代码','引用','清除格式'].map((x,i)=>t('k'+i,x)).join('')}<span style="flex:1"></span>${t('share','分享','p')}${t('more','⋯')}</div>
    <div class="wrap" style="max-width:760px"><h1>周报草稿</h1><p>本周完成了三件事。第一，导出流程改成后台执行；第二，订单页的筛选；第三，修了两处时区问题。</p><p>下周计划见 ${'<a href="#" data-t="plan">计划文档</a>'}，风险见 ${'<a href="#" data-t="risk">风险清单</a>'}。</p></div>`,
    targets: { k2: '加粗', k7: '插入表格的那个', share: '分享按钮', m4: '菜单里的「格式」', k10: '清除格式', risk: '正文里风险清单的链接', k5: '工具栏上的链接按钮' } },
  { name: 'settings', html: `<div style="display:flex"><div class="side">${['通用','账号','通知','隐私','外观','快捷键','关于'].map((x,i)=>`<div class="b" data-t="s${i}" style="display:block;margin:4px 0;border:0;background:${i==2?'#fff':'transparent'}">${x}</div>`).join('')}</div>
    <div class="wrap" style="flex:1"><h1>通知</h1>${[['邮件通知','每天一封摘要'],['桌面提醒','有人提到我时'],['声音','收到消息时响一声'],['免打扰','晚上 10 点到早上 8 点']].map((r,i)=>`<div class="card row" style="justify-content:space-between"><div><b>${r[0]}</b><div style="color:#777">${r[1]}</div></div><div>${t('on'+i,'开')} ${t('off'+i,'关')}</div></div>`).join('')}
    <div class="row" style="margin-top:24px">${t('save','保存','p')}${t('cancel','取消')}${t('defaults','恢复默认')}</div></div></div>`,
    targets: { s3: '左边的隐私', off2: '声音那一项的「关」', on3: '免打扰的开', save: '保存', defaults: '恢复默认', s5: '侧栏里的快捷键', off0: '邮件通知的关' } },
  { name: 'dashboard', html: `<div class="wrap"><div class="row" style="justify-content:space-between"><h1>Overview</h1><div>${t('range','Last 7 days')} ${t('exportcsv','Export CSV')} ${t('newr','New report','p')}</div></div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">${[['Revenue','$48,210'],['Orders','1,204'],['Refunds','37'],['Visitors','18,930'],['Conversion','6.4%'],['Avg. order','$40.04'],['Churn','1.8%'],['NPS','54']].map((r,i)=>`<div class="card"><div style="color:#777">${r[0]}</div><div style="font-size:22px">${r[1]}</div><a href="#" data-t="d${i}">Details</a></div>`).join('')}</div>
    <div class="row" style="margin-top:16px">${t('ack','Acknowledge alerts')}${t('mute','Mute for 1 hour')}${t('invite','Invite teammate')}</div></div>`,
    targets: { d2: 'the Details link under Refunds', exportcsv: 'Export CSV', d6: 'Details on the Churn card', mute: 'Mute for 1 hour', newr: 'the New report button', d5: 'the details of average order', range: 'the date range picker' } },
  { name: 'dialog', html: `<div class="wrap" style="filter:blur(.3px);opacity:.55"><h1>项目文件</h1>${Array.from({length:9},(_,i)=>`<div class="row">📄 设计稿-v${i+1}.fig ${t('open'+i,'打开')}</div>`).join('')}</div>
    <div class="card" style="position:absolute;left:400px;top:220px;width:480px;box-shadow:0 8px 40px #0004"><h1>删除 3 个文件？</h1><p>删除后 30 天内可以在回收站找回。</p><label><input type="checkbox" data-t="dont"> 不再提醒</label>
    <div class="row" style="justify-content:flex-end;margin-top:16px">${t('dcancel','取消')}${t('trash','移到回收站')}${t('forever','永久删除','p')}</div><a href="#" data-t="x" style="position:absolute;right:12px;top:10px">✕</a></div>`,
    targets: { forever: '永久删除', dcancel: '对话框里的取消', trash: '移到回收站', dont: '「不再提醒」那个勾选框', x: '右上角关掉对话框的叉', open4: '后面第五个文件的打开' } },
].map(page => ({ ...page, html: `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${page.html}</body>` }))
