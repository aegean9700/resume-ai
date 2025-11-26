import React, { useState } from 'react';
import { LayoutTemplate, FileUser, Wand2, CheckCircle2, AlertCircle, Sparkles, Loader2, Info, Camera } from 'lucide-react';
import { FileDropzone } from './components/FileDropzone';
import { ResumePreview } from './components/ResumePreview';
import { generateResume } from './services/geminiService';
import { AppStatus, FileData, GenerationResult } from './types';
import mammoth from 'mammoth';

function App() {
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [templateFile, setTemplateFile] = useState<FileData | null>(null);
  const [userResumeFile, setUserResumeFile] = useState<FileData | null>(null);
  const [userPhotoFile, setUserPhotoFile] = useState<FileData | null>(null);
  const [userText, setUserText] = useState<string>("");
  const [inputMethod, setInputMethod] = useState<'upload' | 'text'>('upload');
  const [result, setResult] = useState<GenerationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Helper to convert base64 to ArrayBuffer for mammoth
  const base64ToArrayBuffer = (base64: string) => {
    // Remove data URI scheme if present (though FileData usually has full string)
    // base64 string usually comes as "data:mime;base64,actualdata"
    const base64Part = base64.split(',')[1] || base64;
    
    const binaryString = window.atob(base64Part);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  };

  const handleGenerate = async () => {
    if (!templateFile) return;
    if (inputMethod === 'upload' && !userResumeFile) return;
    if (inputMethod === 'text' && !userText.trim()) return;

    setStatus(AppStatus.ANALYZING);
    setErrorMsg(null);

    try {
      let userContent = "";
      let isFile = false;
      let userMimeType = "";

      // --- 1. Process User Content ---
      if (inputMethod === 'text') {
        userContent = userText;
        isFile = false;
      } else if (userResumeFile) {
        const fileName = userResumeFile.file.name.toLowerCase();
        let fileType = userResumeFile.mimeType;

        // --- SPECIFIC CHECK FOR LEGACY .DOC FILES ---
        // If file ends in .doc (and not .docx) or is strictly msword without being a docx
        if ((fileName.endsWith('.doc') && !fileName.endsWith('.docx')) || (fileType === 'application/msword' && !fileName.endsWith('.docx'))) {
           throw new Error("不支持旧版 Word 格式 (.doc)。请在 Word 中打开简历并“另存为” .docx (Word 文档) 或 PDF。");
        }

        // Robust DOCX Detection: Check extension OR mime type
        // Note: Some browsers report .docx as application/msword, so we trust the extension if it is explicitly .docx
        const isDocx = fileName.endsWith('.docx') || fileType.includes('wordprocessingml');

        if (isDocx) {
          try {
            const arrayBuffer = base64ToArrayBuffer(userResumeFile.base64);
            const result = await mammoth.extractRawText({ arrayBuffer });
            userContent = result.value;
            
            if (!userContent || !userContent.trim()) {
              // Sometimes mammoth returns empty strings for complex docs (text boxes etc)
              // If empty, we prompt user.
               if (result.messages && result.messages.length > 0) {
                 console.warn("Mammoth messages:", result.messages);
               }
               throw new Error("无法提取此 Word 文档的文本。它可能使用了文本框或我们无法读取的格式。请另存为 PDF。");
            }
            // Extracted text is treated as text input, not a file attachment
            isFile = false; 
          } catch (e: any) {
            console.error("DOCX Extraction Error", e);
            throw new Error(e.message || "无法读取 Word 文档。请尝试将其转换为 PDF。");
          }
        } else {
          // Handle PDF or Images
          
          // Fix missing/incorrect MIME types based on extension
          let finalMime = fileType;
          if (!finalMime || finalMime === 'application/octet-stream' || finalMime === 'application/msword') {
             if (fileName.endsWith('.pdf')) finalMime = 'application/pdf';
             else if (fileName.endsWith('.png')) finalMime = 'image/png';
             else if (fileName.endsWith('.jpg') || fileName.endsWith('.jpeg')) finalMime = 'image/jpeg';
             else if (fileName.endsWith('.webp')) finalMime = 'image/webp';
          }

          // Strict Validation
          const isPdf = finalMime === 'application/pdf';
          const isImage = finalMime.startsWith('image/');

          if (!isPdf && !isImage) {
             // Fallback error message if it somehow slipped through
            throw new Error(`不支持的文件类型（${finalMime || '未知'}）。请上传 PDF、图像或 DOCX。`);
          }
          
          // Split base64 to remove scheme for API if needed, but Gemini SDK usually handles full data URI or expects raw.
          // The GoogleGenAI SDK expects JUST the base64 string without the "data:mime;base64," prefix for inlineData
          const rawBase64 = userResumeFile.base64.split(',')[1] || userResumeFile.base64;

          userContent = rawBase64;
          isFile = true;
          userMimeType = finalMime;
        }
      }

      // --- 2. Process Template Content ---
      // Fix missing/incorrect MIME types for template as well
      let templateMime = templateFile.mimeType;
      const templateName = templateFile.file.name.toLowerCase();
      
      if (!templateMime || templateMime === 'application/octet-stream') {
        if (templateName.endsWith('.pdf')) templateMime = 'application/pdf';
        else if (templateName.endsWith('.png')) templateMime = 'image/png';
        else if (templateName.endsWith('.jpg') || templateName.endsWith('.jpeg')) templateMime = 'image/jpeg';
        else if (templateName.endsWith('.webp')) templateMime = 'image/webp';
        else {
           throw new Error("无法确定模板文件类型。请上传有效的 PDF 或图像。");
        }
      }
      
      const templateBase64Raw = templateFile.base64.split(',')[1] || templateFile.base64;

      // --- 3. Call AI ---
      const genResult = await generateResume(
        templateBase64Raw,
        templateMime,
        userContent,
        isFile,
        userMimeType,
        !!userPhotoFile
      );

      // --- 4. Post-process HTML to inject Photo ---
      let finalHtml = genResult.html;
      if (userPhotoFile) {
        // Replace the placeholder {{PROFILE_IMAGE}} with the actual base64 data URI
        finalHtml = finalHtml.replace('{{PROFILE_IMAGE}}', userPhotoFile.base64);
        
        // Safety net: If prompt failed to use placeholder but put a generic src, try to inject via ID
        // (This is a simplified approach; relying on placeholder is safer)
      } else {
         // If no photo provided, remove the placeholder if it exists
         finalHtml = finalHtml.replace('src="{{PROFILE_IMAGE}}"', 'src="" style="display:none"');
      }

      setResult({ ...genResult, html: finalHtml });
      setStatus(AppStatus.COMPLETE);
    } catch (err: any) {
      console.error(err);
      setStatus(AppStatus.ERROR);
      
      let msg = err.message || "发生了意外错误。";
      
      if (msg.includes("400")) {
        msg = "AI 拒绝了该文件格式。请确保您的 PDF/图像文件有效。如果使用 Word，请尝试另存为 PDF。";
      }
      if (msg.includes("503")) {
        msg = "AI 服务当前过载。请稍后重试。";
      }
      
      setErrorMsg(msg);
    }
  };

  const reset = () => {
    setResult(null);
    setStatus(AppStatus.IDLE);
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 text-white p-1.5 rounded-lg">
              <LayoutTemplate size={20} />
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">简历架构师 <span className="text-blue-600">AI</span></h1>
          </div>
          <div className="flex items-center gap-4">
             <a href="https://ai.google.dev" target="_blank" rel="noreferrer" className="text-xs font-medium text-slate-500 hover:text-blue-600">Powered by Gemini</a>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-12">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mb-4">
            复刻外观，<span className="text-blue-600">保留内容。</span>
          </h2>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto">
            上传您喜欢的简历模板（PDF）和您当前的简历（Word/PDF）。
            我们的 AI 将重构您的简历，完美复刻目标风格。
          </p>
        </div>

        <div className="space-y-8">
          {/* Step 1: Template */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 md:p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold">1</div>
              <h3 className="text-xl font-semibold text-slate-900">上传目标风格</h3>
            </div>
            
            <FileDropzone
              label="参考模板"
              description="上传您想模仿的简历设计的 PDF。"
              acceptedFileTypes=".pdf,application/pdf,image/*"
              currentFile={templateFile}
              onFileSelected={setTemplateFile}
              onFileRemoved={() => setTemplateFile(null)}
              icon={<LayoutTemplate size={32} />}
            />
          </div>

          {/* Step 2: User Content */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 md:p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold">2</div>
              <h3 className="text-xl font-semibold text-slate-900">您的当前简历</h3>
            </div>

            <div className="flex gap-4 mb-6 p-1 bg-slate-100 rounded-lg inline-flex">
              <button
                onClick={() => setInputMethod('upload')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${inputMethod === 'upload' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                上传文件 (PDF/Word)
              </button>
              <button
                onClick={() => setInputMethod('text')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${inputMethod === 'text' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                粘贴文本
              </button>
            </div>

            <div className="flex flex-col md:flex-row gap-6">
               <div className="flex-1">
                 {inputMethod === 'upload' ? (
                   <FileDropzone
                     label="您的简历"
                     description="上传您当前的简历（.pdf 或 .docx）。"
                     acceptedFileTypes=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                     currentFile={userResumeFile}
                     onFileSelected={setUserResumeFile}
                     onFileRemoved={() => setUserResumeFile(null)}
                     icon={<FileUser size={32} />}
                   />
                 ) : (
                   <div className="relative">
                     <textarea
                       value={userText}
                       onChange={(e) => setUserText(e.target.value)}
                       placeholder="在此处粘贴您的简历全文内容..."
                       className="w-full h-64 p-4 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all resize-none text-slate-700 placeholder:text-slate-400 outline-none"
                     />
                   </div>
                 )}
               </div>

               {/* Step 3: Photo Upload (New) */}
               <div className="w-full md:w-1/3 shrink-0">
                  <FileDropzone
                    label="个人照片（可选）"
                    variant="mini"
                    acceptedFileTypes="image/jpeg,image/png,image/webp"
                    currentFile={userPhotoFile}
                    onFileSelected={setUserPhotoFile}
                    onFileRemoved={() => setUserPhotoFile(null)}
                    icon={<Camera size={20} />}
                  />
                  <p className="text-xs text-slate-400 mt-2 px-1">
                    如果添加，AI 将将其放置在布局中的适当位置。
                  </p>
               </div>
            </div>
            
            <div className="mt-4 flex items-start gap-2 text-sm text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-100">
              <Info size={16} className="mt-0.5 shrink-0 text-blue-500" />
              <div className="space-y-1">
                <p><strong>支持的格式：</strong> PDF，现代 Word (.docx)，图像。</p>
                <p><strong>不支持：</strong> 旧版 Word (.doc)。请另存为 .docx 或 PDF。</p>
              </div>
            </div>
          </div>

          {/* Action Area */}
          <div className="sticky bottom-6 z-20">
             {errorMsg && (
              <div className="mb-4 bg-red-50 text-red-700 p-4 rounded-xl flex items-center gap-3 border border-red-100 shadow-lg animate-in fade-in slide-in-from-bottom-2">
                <AlertCircle size={20} className="shrink-0" />
                <p>{errorMsg}</p>
              </div>
            )}

            <button
              onClick={handleGenerate}
              disabled={!templateFile || (inputMethod === 'upload' && !userResumeFile) || (inputMethod === 'text' && !userText) || status === AppStatus.ANALYZING || status === AppStatus.GENERATING}
              className={`w-full py-4 px-6 rounded-xl font-bold text-lg shadow-xl shadow-blue-500/20 transition-all flex items-center justify-center gap-3
                ${(!templateFile || (inputMethod === 'upload' && !userResumeFile) || (inputMethod === 'text' && !userText))
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:shadow-blue-500/30 hover:scale-[1.01] active:scale-[0.99]'
                }
              `}
            >
              {(status === AppStatus.ANALYZING || status === AppStatus.GENERATING) ? (
                <>
                  <Loader2 className="animate-spin" size={24} />
                  <span>正在分析并生成...（这可能需要 30 秒）</span>
                </>
              ) : (
                <>
                  <Sparkles size={24} />
                  <span>生成新简历</span>
                </>
              )}
            </button>
          </div>
        </div>
        
        {/* Tips Section (Only if result exists) */}
        {result && result.tips.length > 0 && (
          <div className="mt-12 bg-indigo-50 border border-indigo-100 rounded-2xl p-8">
            <h3 className="text-lg font-bold text-indigo-900 mb-4 flex items-center gap-2">
              <CheckCircle2 className="text-indigo-600" />
              AI 改进建议
            </h3>
            <ul className="space-y-3">
              {result.tips.map((tip, idx) => (
                <li key={idx} className="flex items-start gap-3 text-indigo-800 bg-white/50 p-3 rounded-lg">
                  <span className="bg-indigo-200 text-indigo-700 text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        )}

      </main>

      {/* Result Modal */}
      {result && (
        <ResumePreview 
          htmlContent={result.html} 
          onClose={reset} 
        />
      )}
    </div>
  );
}

export default App;