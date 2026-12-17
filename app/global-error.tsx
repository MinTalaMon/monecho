"use client";

export default function GlobalError(){
  return <html lang="en"><body><main>
    <h1>MonEcho is temporarily unavailable</h1>
    <p role="alert">Please try again in a moment.</p>
    <button type="button" onClick={()=>window.location.reload()}>Reload page</button>
  </main></body></html>;
}
