import Link from "next/link";

type Section = { title: string; paragraphs?: string[]; bullets?: string[] };
export default function PolicyPage({ title, updated, intro, sections }: { title: string; updated: string; intro: string; sections: Section[] }) {
  return <main style={{minHeight:"100vh",background:"#09070f",color:"#f5f0ff",padding:"36px 18px 70px",fontFamily:"Arial,sans-serif"}}>
    <article style={{maxWidth:900,margin:"0 auto"}}>
      <Link href="/" style={{color:"#bd91f3",textDecoration:"none",fontSize:13}}>← Back to VYPR Gaming</Link>
      <div style={{marginTop:34,color:"#b58af3",fontSize:11,fontWeight:800,letterSpacing:3}}>VYPR GAMING · POLICY CENTER</div>
      <h1 style={{fontSize:"clamp(34px,6vw,48px)",margin:"10px 0 8px",letterSpacing:-1}}>{title}</h1>
      <div style={{color:"#91869f",fontSize:12}}>Effective / updated: {updated}</div>
      <p style={{color:"#c7bdcf",fontSize:15,lineHeight:1.8}}>{intro}</p>
      {sections.map((section,i)=><section key={section.title} style={{padding:"18px 0",borderTop:"1px solid #2b2238"}}>
        <h2 style={{fontSize:20,margin:"0 0 10px",color:"#e9ddf8"}}>{i+1}. {section.title}</h2>
        {section.paragraphs?.map((p,j)=><p key={j} style={{color:"#bdb3c9",fontSize:14,lineHeight:1.8,margin:"8px 0"}}>{p}</p>)}
        {section.bullets && <ul style={{color:"#bdb3c9",fontSize:14,lineHeight:1.8,paddingLeft:22}}>{section.bullets.map(item=><li key={item}>{item}</li>)}</ul>}
      </section>)}
      <div style={{borderTop:"1px solid #2b2238",paddingTop:18,color:"#8f849d",fontSize:12}}>Questions about this policy? Contact VYPR through the <Link href="/support" style={{color:"#bd91f3"}}>Help &amp; Support</Link> page. <Link href="/terms" style={{color:"#bd91f3"}}>Terms</Link> · <Link href="/privacy" style={{color:"#bd91f3"}}>Privacy</Link> · <Link href="/refund-policy" style={{color:"#bd91f3"}}>Refunds</Link></div>
    </article>
  </main>;
}
