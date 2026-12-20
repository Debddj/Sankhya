import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
export function MathText({children,className=""}:{children:string;className?:string}){return <div className={`math-content ${className}`}><ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[[rehypeKatex,{throwOnError:false,strict:false}]]}>{children}</ReactMarkdown></div>}
