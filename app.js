(() => {
  const $ = (id) => document.getElementById(id);
  const tg = window.Telegram?.WebApp;
  if (tg) { tg.ready(); tg.expand(); applyTelegramTheme(tg.themeParams || {}); tg.onEvent?.("themeChanged", () => applyTelegramTheme(tg.themeParams || {})); }
  function applyTelegramTheme(p) {
    const root = document.documentElement;
    if (p.bg_color) root.style.setProperty("--bg", p.bg_color);
    if (p.secondary_bg_color) root.style.setProperty("--paper", p.secondary_bg_color);
    if (p.text_color) root.style.setProperty("--ink", p.text_color);
    if (p.hint_color) root.style.setProperty("--muted", p.hint_color);
    if (p.button_color) root.style.setProperty("--teal", p.button_color);
    if (p.button_text_color) root.style.setProperty("--paper", p.secondary_bg_color || "#fff");
  }

  const state = {degrees:true, answer:0, memory:0, history:[], advanced:false, graphDegrees:false, mode:"function", range:[-10,10], lastGraph:null, view:null};
  try { const saved = JSON.parse(localStorage.getItem("mathstudio-state") || "{}"); Object.assign(state, saved, {lastGraph:null,view:null}); } catch {}
  const save = () => { try { localStorage.setItem("mathstudio-state", JSON.stringify({...state,lastGraph:null,view:null})); } catch {} };
  const fmt = (value) => {
    if (!Number.isFinite(value)) return "—";
    if (Object.is(value,-0) || value===0) return "0";
    return Math.abs(value)>=1e12 || Math.abs(value)<1e-8 ? value.toPrecision(7).replace(/\.0+(?=e|$)/,"").replace(/(\.\d*?[1-9])0+(?=e|$)/,"$1") : Number(value.toPrecision(10)).toString();
  };
  function normalize(s) { return s.trim().replace(/^\s*(?:f\(x\)|y)\s*=\s*/i,"").replace(/[π]/g,"pi").replace(/τ/g,"tau").replace(/[×·]/g,"*").replace(/[÷]/g,"/").replace(/[−–]/g,"-").replace(/²/g,"^2").replace(/³/g,"^3").replace(/,/g,"."); }
  function tokensFor(source) {
    const s=normalize(source), raw=[]; let i=0;
    while(i<s.length) {
      if (/\s/.test(s[i])) { i++; continue; }
      const tail=s.slice(i), number=tail.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i), name=tail.match(/^[a-z_][a-z_0-9]*/i);
      if(number){raw.push({t:"num",v:Number(number[0])});i+=number[0].length;continue;}
      if(name){raw.push({t:"name",v:name[0].toLowerCase()});i+=name[0].length;continue;}
      if("+-*/%^!(),".includes(s[i])){raw.push({t:s[i],v:s[i]});i++;continue;}
      throw Error("В формуле есть недопустимый символ.");
    }
    if(raw.length>100) throw Error("Формула слишком длинная.");
    const out=[]; const endsValue=(t)=>t&&(t.t==="num"||t.t===")"||t.t==="!"||t.t==="%"||(t.t==="name"&&!functions.has(t.v)));
    const startsValue=(t)=>t&&(t.t==="num"||t.t==="("||t.t==="name");
    for(const t of raw){const prev=out[out.length-1]; if(endsValue(prev)&&startsValue(t)&&!(prev.t==="name"&&functions.has(prev.v)&&t.t==="(")) out.push({t:"*",v:"*"}); out.push(t);}
    return out;
  }
  const functions=new Set(["sin","cos","tan","asin","acos","atan","sqrt","cbrt","abs","ln","log","log10","log2","exp","sinh","cosh","tanh","floor","ceil","round","factorial"]);
  function evaluate(source, {degrees=state.degrees, variables={}}={}) {
    const ts=tokensFor(source); let pos=0; const peek=()=>ts[pos]||{t:"eof"}; const take=(t)=>{if(peek().t!==t)throw Error("Проверьте формулу и скобки.");return ts[pos++];};
    const vals={pi:Math.PI,e:Math.E,tau:2*Math.PI,...Object.fromEntries(Object.entries(variables).map(([k,v])=>[k.toLowerCase(),Number(v)]))};
    function expr(min=0,depth=0){if(depth>100)throw Error("Формула слишком сложная.");let t=ts[pos++],left;
      if(!t)throw Error("Введите выражение.");
      if(t.t==="num"){if(!Number.isFinite(t.v)||Math.abs(t.v)>1e9)throw Error("Число выходит за допустимые пределы.");left=t.v;}
      else if(t.t==="+")left=expr(25,depth+1);
      else if(t.t==="-")left=-expr(25,depth+1);
      else if(t.t==="("){left=expr(0,depth+1);take(")");}
      else if(t.t==="name"){
        if(functions.has(t.v)){take("(");const arg=expr(0,depth+1);take(")");left=call(t.v,arg,degrees);}
        else if(Object.hasOwn(vals,t.v))left=vals[t.v];
        else throw Error(t.v==="x"?"Для x укажите значение или постройте график.":`Неизвестная переменная «${t.v}».`);
      } else throw Error("Проверьте начало выражения.");
      while(true){const op=peek().t;
        if(op==="!"||op==="%"){if(40<min)break;pos++;left=op==="!"?factorial(left):left/100;continue;}
        const prec={"+":10,"-":10,"*":20,"/":20,"%":20,"^":30}[op]||-1;if(prec<min)break;pos++;const right=expr(prec+(op==="^"?0:1),depth+1);
        if(op==="+")left+=right;else if(op==="-")left-=right;else if(op==="*")left*=right;else if(op==="/"){if(right===0)throw Error("На ноль делить нельзя.");left/=right;}else if(op==="%")throw Error("Остаток от деления не поддерживается.");else left=Math.pow(left,right);
      }
      if(!Number.isFinite(left))throw Error("Результат не является конечным действительным числом.");return left;
    }
    if(!ts.length)throw Error("Введите выражение.");const result=expr();if(pos!==ts.length)throw Error("Проверьте формулу и скобки.");return result;
  }
  function factorial(x){if(x<0||!Number.isInteger(x)||x>170)throw Error("Факториал доступен для целых чисел от 0 до 170.");let r=1;for(let i=2;i<=x;i++)r*=i;return r;}
  function call(name,x,degrees){const a=degrees?x*Math.PI/180:x;const d=degrees?180/Math.PI:1;const f={sin:()=>Math.sin(a),cos:()=>Math.cos(a),tan:()=>Math.tan(a),asin:()=>Math.asin(x)*d,acos:()=>Math.acos(x)*d,atan:()=>Math.atan(x)*d,sqrt:()=>Math.sqrt(x),cbrt:()=>Math.sign(x)*Math.abs(x)**(1/3),abs:()=>Math.abs(x),ln:()=>Math.log(x),log:()=>Math.log10(x),log10:()=>Math.log10(x),log2:()=>Math.log2(x),exp:()=>Math.exp(x),sinh:()=>Math.sinh(x),cosh:()=>Math.cosh(x),tanh:()=>Math.tanh(x),floor:()=>Math.floor(x),ceil:()=>Math.ceil(x),round:()=>Math.round(x),factorial:()=>factorial(x)}[name];if(!f)throw Error("Эта функция не поддерживается.");const r=f();if(!Number.isFinite(r))throw Error("Для этой функции нет конечного действительного значения.");return r;}
  function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2300);}
  function setScreen(id){document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.screen===id));document.querySelectorAll(".screen").forEach(s=>s.classList.toggle("active",s.id===id));if(id==="graph")requestAnimationFrame(drawGraph);}
  document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>setScreen(b.dataset.screen)));
  const expression=$("expression"); $("angle-toggle").textContent=state.degrees?"DEG":"RAD";
  function calculate(){try{const e=expression.value.trim(),r=evaluate(e,{variables:{ans:state.answer}});state.answer=r;state.history.unshift({e,r});state.history=state.history.slice(0,16);$("result").textContent=fmt(r);renderHistory();save();tg?.HapticFeedback?.notificationOccurred?.("success");}catch(err){$("result").textContent="Ошибка";toast(err.message);tg?.HapticFeedback?.notificationOccurred?.("error");}}
  $("keypad").addEventListener("click",ev=>{const b=ev.target.closest("button");if(!b)return;if(b.dataset.action==="calculate")return calculate();if(b.dataset.action==="clear"){expression.value="";$("result").textContent="—";expression.focus();return;}if(b.dataset.action==="delete"){const a=expression.selectionStart,z=expression.selectionEnd;expression.setRangeText(a===z?expression.value.slice(Math.max(0,a-1),a):"",Math.max(0,a-1),z,"end");expression.focus();return;}insertAtCursor(expression,b.dataset.insert||"");});
  function insertAtCursor(input,text){const a=input.selectionStart??input.value.length,z=input.selectionEnd??a;input.setRangeText(text,a,z,"end");input.focus();}
  $("function-keys").addEventListener("click",ev=>{const b=ev.target.closest("[data-insert]");if(b)insertAtCursor(expression,b.dataset.insert);});
  expression.addEventListener("keydown",ev=>{if(ev.key==="Enter"){ev.preventDefault();calculate();}});
  $("angle-toggle").addEventListener("click",()=>{state.degrees=!state.degrees;$("angle-toggle").textContent=state.degrees?"DEG":"RAD";save();});
  $("more-functions").addEventListener("click",()=>{if(state.advanced)return;state.advanced=true;for(const [name,token] of [["asin","asin("],["acos","acos("],["atan","atan("],["abs","abs("],["∛","cbrt("],["exp","exp("],["1/x","^-1"]]){const b=document.createElement("button");b.textContent=name;b.dataset.insert=token;$("function-keys").append(b);}$("more-functions").textContent="Дополнительные функции";});
  document.querySelectorAll("[data-memory]").forEach(b=>b.addEventListener("click",()=>{const action=b.dataset.memory;if(action==="clear")state.memory=0;else if(action==="add")state.memory+=state.answer;else if(action==="subtract")state.memory-=state.answer;else insertAtCursor(expression,fmt(state.memory));$("memory-value").textContent=fmt(state.memory);save();}));
  function renderHistory(){const box=$("history");box.replaceChildren();if(!state.history.length){const s=document.createElement("span");s.className="muted";s.textContent="История появится после вычислений.";box.append(s);return;}for(const h of state.history){const b=document.createElement("button");b.className="history-row";const x=document.createElement("span"),r=document.createElement("span");x.textContent=h.e;r.textContent=fmt(h.r);b.append(x,r);b.addEventListener("click",()=>{expression.value=h.e;expression.focus();});box.append(b);}}
  $("clear-history").addEventListener("click",()=>{state.history=[];renderHistory();save();});$("memory-value").textContent=fmt(state.memory);renderHistory();

  document.querySelectorAll(".mode").forEach(b=>b.addEventListener("click",()=>{state.mode=b.dataset.mode;state.view=null;document.querySelectorAll(".mode").forEach(x=>x.classList.toggle("active",x===b));$("function-panel").classList.toggle("hidden",state.mode!=="function");$("parabola-panel").classList.toggle("hidden",state.mode!=="parabola");$("chart-title").textContent=state.mode==="function"?"График функции":"Квадратичная парабола";$("graph-report").textContent="Введите формулу или коэффициенты и постройте график.";drawGraph();}));
  $("graph-angle").textContent=state.graphDegrees?"DEG":"RAD";$("graph-angle").addEventListener("click",()=>{$("graph-angle").textContent=state.graphDegrees?"RAD":"DEG";state.graphDegrees=!state.graphDegrees;});
  document.querySelectorAll("[data-example]").forEach(b=>b.addEventListener("click",()=>{$("formula").value=b.dataset.example;plotFunction();}));$("plot-function").addEventListener("click",plotFunction);$("plot-parabola").addEventListener("click",plotParabola);
  function readRange(prefix=""){const low=Number($(prefix+"x-min").value),high=Number($(prefix+"x-max").value);if(!Number.isFinite(low)||!Number.isFinite(high)||low>=high||high-low>1e6)throw Error("Задайте конечный диапазон x, где начало меньше конца (размах до 1 000 000).");return [low,high];}
  function plotFunction(){try{const [low,high]=readRange();const formula=$("formula").value.trim();let validPoint=false,lastError;for(let i=0;i<=80;i++){const x=low+(high-low)*(i+.371)/81;try{evaluate(formula,{degrees:state.graphDegrees,variables:{x}});validPoint=true;break;}catch(error){lastError=error;}}if(!validPoint)throw lastError||Error("На этом диапазоне нет действительных значений.");state.range=[low,high];state.lastGraph={kind:"function",formula,low,high};state.view=null;$("graph-error").textContent="";$("graph-report").textContent=`f(x) = ${formula}\nДиапазон построения: [${fmt(low)}; ${fmt(high)}]`;drawGraph();}catch(e){$("graph-error").textContent=e.message;}}
  function quadratic(a,b,c){if(![a,b,c].every(Number.isFinite)||![a,b,c].every(x=>Math.abs(x)<=1e9))throw Error("Введите конечные коэффициенты от −1 000 000 000 до 1 000 000 000.");if(a===0)throw Error("Для квадратичной функции коэффициент a должен быть не равен нулю.");const d=b*b-4*a*c;if(!Number.isFinite(d))throw Error("Коэффициенты слишком велики.");const xv=-b/(2*a),yv=a*xv*xv+b*xv+c;if(!Number.isFinite(xv)||!Number.isFinite(yv))throw Error("Коэффициенты слишком велики для полного анализа.");return{d,xv,yv,roots:d>0?[(-b-Math.sqrt(d))/(2*a),(-b+Math.sqrt(d))/(2*a)]:d===0?[xv]:[]};}
  function plotParabola(){try{const a=Number($("coef-a").value),b=Number($("coef-b").value),c=Number($("coef-c").value),[low,high]=readRange("p-");const q=quadratic(a,b,c);state.range=[low,high];state.lastGraph={kind:"parabola",a,b,c,low,high};state.view=null;$("graph-error").textContent="";$("graph-report").textContent=quadraticReport(a,b,c,q);drawGraph();}catch(e){$("graph-error").textContent=e.message;}}
  function quadraticReport(a,b,c,q){const {d,xv,yv,roots}=q;const lines=[`y = ${fmt(a)}x² + (${fmt(b)})x + (${fmt(c)})`,a>0?"Парабола направлена вверх.":"Парабола направлена вниз.",`Вершина: (${fmt(xv)}; ${fmt(yv)})`,`Дискриминант: D = ${fmt(d)}`,roots.length===2?`Корни: x₁ = ${fmt(roots[0])}, x₂ = ${fmt(roots[1])}`:roots.length===1?`Один корень: x = ${fmt(xv)}`:"Действительных корней нет.","Область определения: (−∞; +∞)",`Область значений: ${a>0?`[${fmt(yv)}; +∞)`:`(−∞; ${fmt(yv)}]`}`];if(d>0){const [l,r]=roots;lines.push(a>0?`y > 0 при x < ${fmt(l)} или x > ${fmt(r)}; y < 0 при ${fmt(l)} < x < ${fmt(r)}.`:`y < 0 при x < ${fmt(l)} или x > ${fmt(r)}; y > 0 при ${fmt(l)} < x < ${fmt(r)}.`);}else if(d===0)lines.push(a>0?`y ≥ 0 при всех x; y = 0 при x = ${fmt(xv)}.`:`y ≤ 0 при всех x; y = 0 при x = ${fmt(xv)}.`);else lines.push(a>0?"y > 0 при всех x.":"y < 0 при всех x.");lines.push(a>0?`Убывает до x = ${fmt(xv)}, затем возрастает. Минимум: ${fmt(yv)}.`:`Возрастает до x = ${fmt(xv)}, затем убывает. Максимум: ${fmt(yv)}.`);return lines.join("\n");}
  function graphValue(graph,x){
    if(graph.kind==="function") return evaluate(graph.formula,{degrees:state.graphDegrees,variables:{x}});
    return graph.a*x*x+graph.b*x+graph.c;
  }
  function niceStep(raw){
    if(!Number.isFinite(raw)||raw<=0)return 1;
    const power=Math.pow(10,Math.floor(Math.log10(raw)));
    const fraction=raw/power;
    return (fraction<=1?1:fraction<=2?2:fraction<=5?5:10)*power;
  }
  function syncViewInputs(){
    if(!state.view||!state.lastGraph)return;
    const rect=$("plot").getBoundingClientRect(),plotWidth=Math.max(1,rect.width-50);
    const span=state.view.unitsPerPixel*plotWidth,low=state.view.centerX-span/2,high=state.view.centerX+span/2;
    state.range=[low,high];state.lastGraph.low=low;state.lastGraph.high=high;
    if(state.lastGraph.kind==="function"){
      $("x-min").value=fmt(low);$("x-max").value=fmt(high);
    }else{
      $("p-x-min").value=fmt(low);$("p-x-max").value=fmt(high);
    }
  }
  function drawGraph(){
    const canvas=$("plot"),rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
    const ctx=canvas.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);
    const w=rect.width,h=rect.height,L=40,R=10,T=12,B=25;
    const plotWidth=Math.max(1,w-L-R),plotHeight=Math.max(1,h-T-B);
    ctx.clearRect(0,0,w,h);
    const styles=getComputedStyle(document.documentElement);
    const bg=styles.getPropertyValue("--bg").trim()||"#f4f7f5";
    const grid=styles.getPropertyValue("--line").trim()||"#e3eae6";
    const ink=styles.getPropertyValue("--muted").trim()||"#73817d";
    const curve=styles.getPropertyValue("--coral").trim()||"#db775f";
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    const graph=state.lastGraph;if(!graph)return;
    if(!state.view){
      const low=graph.low,high=graph.high,centerX=(low+high)/2;
      let centerY=NaN;
      try{centerY=graphValue(graph,centerX);}catch{}
      if(!Number.isFinite(centerY)){
        const values=[];
        for(let i=0;i<=80;i++){
          const x=low+(high-low)*i/80;
          try{const y=graphValue(graph,x);if(Number.isFinite(y)&&Math.abs(y)<1e7)values.push(y);}catch{}
        }
        values.sort((a,b)=>a-b);
        centerY=values.length?values[Math.floor(values.length/2)]:0;
      }
      state.view={centerX,centerY,unitsPerPixel:(high-low)/plotWidth};
    }
    const scale=state.view.unitsPerPixel;
    if(!Number.isFinite(scale)||scale<=0)return;
    const xSpan=plotWidth*scale,ySpan=plotHeight*scale;
    const xMin=state.view.centerX-xSpan/2,xMax=state.view.centerX+xSpan/2;
    const yMin=state.view.centerY-ySpan/2,yMax=state.view.centerY+ySpan/2;
    const px=x=>L+(x-xMin)/scale,py=y=>T+(yMax-y)/scale;
    ctx.lineWidth=1;ctx.strokeStyle=grid;ctx.fillStyle=ink;ctx.font="10px system-ui";
    const step=niceStep(scale*70);
    for(let x=Math.ceil(xMin/step-1e-10)*step;x<=xMax+step*1e-10;x+=step){
      const xx=px(x);ctx.beginPath();ctx.moveTo(xx,T);ctx.lineTo(xx,h-B);ctx.stroke();
      ctx.textAlign="center";ctx.textBaseline="alphabetic";ctx.fillText(fmt(x),xx,h-5);
    }
    for(let y=Math.ceil(yMin/step-1e-10)*step;y<=yMax+step*1e-10;y+=step){
      const yy=py(y);ctx.beginPath();ctx.moveTo(L,yy);ctx.lineTo(w-R,yy);ctx.stroke();
      ctx.textAlign="left";ctx.textBaseline="middle";ctx.fillText(fmt(y),3,yy);
    }
    ctx.strokeStyle=ink;ctx.lineWidth=1.5;
    if(xMin<=0&&xMax>=0){ctx.beginPath();ctx.moveTo(px(0),T);ctx.lineTo(px(0),h-B);ctx.stroke();}
    if(yMin<=0&&yMax>=0){ctx.beginPath();ctx.moveTo(L,py(0));ctx.lineTo(w-R,py(0));ctx.stroke();}
    ctx.save();ctx.beginPath();ctx.rect(L,T,plotWidth,plotHeight);ctx.clip();
    ctx.strokeStyle=curve;ctx.lineWidth=2.5;ctx.beginPath();
    let started=false;const count=Math.max(200,Math.floor(plotWidth*1.4));
    for(let i=0;i<=count;i++){
      const x=xMin+xSpan*i/count;let y;
      try{y=graphValue(graph,x);}catch{y=NaN;}
      if(!Number.isFinite(y)||Math.abs(y)>=1e7){started=false;continue;}
      if(!started){ctx.moveTo(px(x),py(y));started=true;}else ctx.lineTo(px(x),py(y));
    }
    ctx.stroke();ctx.restore();
    $("graph-error").textContent="";syncViewInputs();
  }
  $("zoom-in").addEventListener("click",()=>zoom(.7));
  $("zoom-out").addEventListener("click",()=>zoom(1.4));
  function zoom(f){
    if(!state.view)return;
    const next=state.view.unitsPerPixel*f;
    if(!Number.isFinite(next)||next<1e-9||next>1e6)return;
    state.view.unitsPerPixel=next;drawGraph();
  }
  const graphCanvas=$("plot");let drag=null;
  graphCanvas.addEventListener("pointerdown",ev=>{
    if(!state.lastGraph||ev.button!==0)return;
    drag={id:ev.pointerId,x:ev.clientX,y:ev.clientY};
    graphCanvas.classList.add("dragging");graphCanvas.setPointerCapture(ev.pointerId);ev.preventDefault();
  });
  graphCanvas.addEventListener("pointermove",ev=>{
    if(!drag||drag.id!==ev.pointerId||!state.view)return;
    const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
    state.view.centerX-=dx*state.view.unitsPerPixel;
    state.view.centerY+=dy*state.view.unitsPerPixel;
    drag.x=ev.clientX;drag.y=ev.clientY;drawGraph();ev.preventDefault();
  });
  const finishDrag=ev=>{
    if(!drag||drag.id!==ev.pointerId)return;
    drag=null;graphCanvas.classList.remove("dragging");
  };
  graphCanvas.addEventListener("pointerup",finishDrag);
  graphCanvas.addEventListener("pointercancel",finishDrag);
  $("reset-chart").addEventListener("click",()=>{
    state.view=null;state.range=[-10,10];
    if(state.mode==="function"){$("x-min").value=-10;$("x-max").value=10;plotFunction();}
    else{$("p-x-min").value=-10;$("p-x-max").value=10;plotParabola();}
  });
  window.addEventListener("resize",()=>requestAnimationFrame(drawGraph));
  $("solve-equation").addEventListener("click",()=>{try{const a=Number($("eq-a").value),b=Number($("eq-b").value),c=Number($("eq-c").value);if(![a,b,c].every(Number.isFinite))throw Error("Введите конечные числа во все три поля.");if(a===0){$("solution-title").textContent="Это не квадратное уравнение";$("solution-text").textContent="Коэффициент a должен быть не равен нулю.";return;}const d=b*b-4*a*c;if(!Number.isFinite(d))throw Error("Коэффициенты слишком велики для вычисления.");let title,lines=[`D = b² − 4ac = ${fmt(d)}`];if(d>0){const roots=[(-b-Math.sqrt(d))/(2*a),(-b+Math.sqrt(d))/(2*a)].sort((x,y)=>x-y);title="Два действительных корня";lines.push(`x₁ = ${fmt(roots[0])}`,`x₂ = ${fmt(roots[1])}`);}else if(d===0){const x=-b/(2*a);title="Один корень (x₁ = x₂)";lines.push(`x₁ = ${fmt(x)}`,`x₂ = ${fmt(x)}`);}else{title="Действительных корней нет";lines.push("x₁ и x₂: действительных корней нет");}$("solution-title").textContent=title;$("solution-text").textContent=lines.join("\n");}catch(e){toast(e.message);}});$("clear-equation").addEventListener("click",()=>{$("eq-a").value="";$("eq-b").value="";$("eq-c").value="";$("solution-title").textContent="Введите коэффициенты и нажмите «Решить».";$("solution-text").textContent="";});
  document.querySelectorAll("[data-insert]").forEach(b=>{if(!b.closest("#keypad")&&!b.closest("#function-keys"))b.addEventListener("click",()=>insertAtCursor(expression,b.dataset.insert));});
})();
