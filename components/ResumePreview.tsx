import React, { useRef, useEffect, useState } from 'react';
import { Download, Printer, FileText, Check, Loader2, AlertTriangle } from 'lucide-react';

// Declare html2pdf for TypeScript since it's loaded via CDN
declare var html2pdf: any;

interface ResumePreviewProps {
  htmlContent: string;
  onClose: () => void;
}

export const ResumePreview: React.FC<ResumePreviewProps> = ({ htmlContent, onClose }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (iframeRef.current) {
      const doc = iframeRef.current.contentDocument;
      if (doc) {
        doc.open();
        // Inject print styles and fix layout issues
        const printStyles = `
          <style>
            @media print {
              @page { margin: 0; size: auto; }
              body { 
                -webkit-print-color-adjust: exact !important; 
                print-color-adjust: exact !important; 
              }
            }
            /* Smart Page Breaks */
            .break-inside-avoid, 
            tr.break-inside-avoid, 
            div.break-inside-avoid,
            article, 
            section,
            .job-entry,
            blockquote,
            li {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            
            h1, h2, h3, h4, h5 {
              page-break-after: avoid !important;
              break-after: avoid !important;
            }

            img {
              page-break-inside: avoid !important;
            }

            /* Ensure text wraps in preview */
            td, th {
              word-break: break-word;
              overflow-wrap: break-word;
            }
            
            body { overflow-y: auto; height: auto; }
          </style>
        `;
        doc.write(htmlContent + printStyles);
        doc.close();
      }
    }
  }, [htmlContent]);

  const handlePrintPdf = () => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.print();
    }
  };

  const handleDownloadDirectPdf = async () => {
    if (!iframeRef.current?.contentDocument?.body) return;
    
    setIsProcessing(true);
    try {
      const element = iframeRef.current.contentDocument.body;
      
      const opt = {
        // Generous margins (Top, Right, Bottom, Left) in mm to prevent cutting off text
        margin: [10, 10, 10, 10], 
        filename: '我的简历.pdf',
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { 
          scale: 2, 
          useCORS: true, 
          letterRendering: true,
        }, 
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        // Use 'avoid-all' to try keeping elements together, 'css' respects our break-inside-avoid class
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
      };

      await html2pdf().set(opt).from(element).save();
    } catch (e) {
      console.error("PDF Gen Error:", e);
      alert("无法直接生成 PDF。请作为备份使用“打印”按钮。");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadWord = () => {
    setIsProcessing(true);
    setTimeout(() => {
      try {
        const iframe = iframeRef.current;
        if (!iframe || !iframe.contentDocument) return;

        // 1. CLONE
        const clonedBody = iframe.contentDocument.body.cloneNode(true) as HTMLElement;

        // 2. PREPARE STYLES
        const realElements = iframe.contentDocument.body.querySelectorAll('*');
        const clonedElements = clonedBody.querySelectorAll('*');

        const propertiesToInline = [
          'color', 'background-color', 'font-size', 'font-family', 'font-weight',
          'text-align', 'margin', 'padding', 'border', 'border-bottom', 'border-top', 
          'border-left', 'border-right', 'display', 'line-height', 'vertical-align', 
          'list-style-type', 'list-style', 'text-transform', 'letter-spacing'
        ];

        // 3. ITERATE ELEMENTS
        realElements.forEach((el, index) => {
          if (index < clonedElements.length) {
            const realEl = el as HTMLElement;
            const cloneEl = clonedElements[index] as HTMLElement;
            const computed = window.getComputedStyle(realEl);
            
            let inlineStyle = "";
            propertiesToInline.forEach(prop => {
               const val = computed.getPropertyValue(prop);
               if (val && val !== 'rgba(0, 0, 0, 0)' && val !== 'auto' && val !== 'normal' && val !== '0px') {
                  inlineStyle += `${prop}:${val};`;
               }
            });
            
            // --- FIX FOR WORD: IMAGES ---
            if (realEl.tagName === 'IMG') {
               // Word needs Explicit Pixel Width/Height in attributes
               const rect = realEl.getBoundingClientRect();
               // Use rendered size, or intrinsic if rendered is 0
               const w = rect.width || parseFloat(computed.width) || 100;
               const h = rect.height || parseFloat(computed.height) || 100;
               
               cloneEl.setAttribute('width', Math.round(w).toString());
               cloneEl.setAttribute('height', Math.round(h).toString());
               
               // Also force style width to pixels (not auto/%)
               inlineStyle += `width:${Math.round(w)}px !important; height:${Math.round(h)}px !important; max-width: ${Math.round(w)}px;`;
            }

            // --- FIX FOR WORD: TEXT HIDDEN / WRAPPING ---
            // Force text to wrap
            inlineStyle += "white-space: normal !important;";
            
            // Remove overflow hidden which hides text in Word
            inlineStyle = inlineStyle.replace(/overflow:[^;]+;/g, 'overflow: visible;');
            
            // Tables: Remove fixed layout if it causes issues, usually safe to keep if widths are defined
            if (realEl.tagName === 'TABLE') {
               // Ensure table fits page
               inlineStyle += "width: 100% !important; max-width: 100% !important;";
            }
            
            if (realEl.tagName === 'TD' || realEl.tagName === 'TH') {
               inlineStyle += "word-wrap: break-word; word-break: break-word; overflow-wrap: break-word;";
            }

            cloneEl.setAttribute('style', (cloneEl.getAttribute('style') || '') + inlineStyle);
            cloneEl.removeAttribute('class');
          }
        });

        // 4. GENERATE WORD XML
        const wordXml = `
          <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
          <head>
            <meta charset='utf-8'>
            <title>Resume</title>
            <!--[if gte mso 9]>
            <xml>
              <w:WordDocument>
                <w:View>Print</w:View>
                <w:Zoom>100</w:Zoom>
              </w:WordDocument>
            </xml>
            <![endif]-->
            <style>
              body { font-family: sans-serif; }
              /* Force tables to behave in Word */
              table { border-collapse: collapse; width: 100%; table-layout: fixed; }
              td { vertical-align: top; word-wrap: break-word; }
              img { max-width: 100%; }
            </style>
          </head>
          <body>
            ${clonedBody.innerHTML}
          </body>
          </html>
        `;

        const blob = new Blob(['\ufeff', wordXml], { type: 'application/msword' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = '我的简历.doc';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

      } catch (err) {
        console.error("Word Export Error", err);
        alert("导出 Word 失败。");
      } finally {
        setIsProcessing(false);
      }
    }, 100);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/90 backdrop-blur-sm flex flex-col items-center justify-center p-4 md:p-6">
      <div className="bg-white w-full max-w-6xl h-full max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="h-auto md:h-20 border-b px-6 py-4 flex flex-col md:flex-row items-start md:items-center justify-between bg-white shrink-0 gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-800">预览与下载</h2>
            <p className="text-xs text-slate-500 hidden md:block">查看格式。如有需要请调整缩放。</p>
          </div>
          
          <div className="flex flex-wrap items-center gap-2 md:gap-3 w-full md:w-auto">
             <button 
              onClick={handleDownloadWord}
              disabled={isProcessing}
              className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-lg transition-all shadow-sm"
            >
              {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <FileText size={18} className="text-blue-600" />}
              <span>Word (.doc)</span>
            </button>
            
            <button 
              onClick={handleDownloadDirectPdf}
              disabled={isProcessing}
              className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-md transition-all"
            >
              {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
              <span>下载 PDF</span>
            </button>
            
            <div className="w-px h-8 bg-slate-200 mx-2 hidden md:block"></div>
            
            <button 
              onClick={onClose}
              className="ml-auto md:ml-0 text-slate-400 hover:text-slate-600 p-2 hover:bg-slate-100 rounded-full transition-colors"
            >
              <span className="sr-only">关闭</span>
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 bg-slate-100 overflow-hidden relative flex flex-col">
          <div className="bg-blue-50 text-blue-800 px-4 py-2 text-xs font-medium text-center border-b border-blue-100 flex items-center justify-center gap-2">
             <Check size={14} />
             <span><strong>格式检查：</strong> PDF 页边距已调整。Word 图片已优化。</span>
          </div>

          <div className="flex-1 p-4 md:p-8 overflow-auto flex justify-center">
            <div className="bg-white shadow-2xl w-[210mm] min-h-[297mm] mx-auto origin-top transition-transform">
              <iframe 
                ref={iframeRef}
                title="Resume Preview"
                className="w-full h-[1200px] border-none" 
                sandbox="allow-scripts allow-same-origin allow-modals"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};