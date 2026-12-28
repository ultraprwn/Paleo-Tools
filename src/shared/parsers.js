// One boolean-expression evaluator and one formula compiler for both games.
export function evaluateBoolean(tokens, test)
{
  if(!tokens.length)
    return true;
  let pos=0;
  const atom=()=>{
    if(pos>=tokens.length)
      return false;
    if(tokens[pos]==="!")
    {
      pos++; return !atom();
    }
    if(tokens[pos]==="(")
    {
      pos++; const v=or();
      if(tokens[pos]===")")
        pos++;
      return v;
    }
    return test(tokens[pos++]);
  };
  // Both sides are always parsed (no short-circuit), so the read position stays correct.
  const and=()=>{
    let v=atom();
    while(tokens[pos]==="&&")
    {
      pos++; const r=atom(); v=v&&r;
    }
    return v;
  };
  const or=()=>{
    let v=and();
    while(tokens[pos]==="||")
    {
      pos++; const r=and(); v=v||r;
    }
    return v;
  };
  return or();
}

const PREC={"+":1,"-":1,"*":2,"/":2};

// + - * /, parentheses and implicit multiplication ("2HP", "2(HP+ATK)").
export function compileFormula(expr, statKey)
{
  const raw=expr.match(/\d+\.?\d*|\.\d+|[A-Za-z_]+|[+\-*/()]/g);
  if(!raw)
    return null;
  const output=[], ops=[];
  let prevValue=false;
  const operator=op=>{
    while(ops.length && PREC[ops[ops.length-1]]>=PREC[op])
      output.push(ops.pop());
    ops.push(op);
  };
  for(const t of raw)
  {
    if(t===")")
    {
      while(ops.length && ops[ops.length-1]!=="(")
        output.push(ops.pop());
      ops.pop(); prevValue=true;
    }
    else if(PREC[t])
    {
      operator(t); prevValue=false;
    }
    else
    {
      if(prevValue)
        operator("*");
      if(t==="(")
        ops.push(t);
      else
        output.push(/^[\d.]/.test(t) ? Number(t) : {key:statKey(t.toUpperCase())});
      prevValue=t!=="(";
    }
  }
  while(ops.length)
    output.push(ops.pop());
  return values=>{
    const stack=[];
    for(const t of output)
      if(typeof t==="number")
        stack.push(t);
      else if(typeof t==="object")
        stack.push(values[t.key]??0);
      else if(t!=="(")
      {
        const b=stack.pop()??0, a=stack.pop()??0;
        stack.push(t==="+"?a+b:t==="-"?a-b:t==="*"?a*b:b!==0?a/b:0);
      }
    return stack[0]??0;
  };
}
