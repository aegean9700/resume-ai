import React, { useCallback, useState } from 'react';
import { Upload, FileText, X, FileType, AlertTriangle, Image as ImageIcon } from 'lucide-react';
import { FileData } from '../types';

interface FileDropzoneProps {
  label: string;
  description?: string;
  acceptedFileTypes: string; // e.g., "application/pdf,image/*"
  onFileSelected: (fileData: FileData) => void;
  onFileRemoved: () => void;
  currentFile: FileData | null;
  icon?: React.ReactNode;
  variant?: 'default' | 'mini';
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  label,
  description,
  acceptedFileTypes,
  onFileSelected,
  onFileRemoved,
  currentFile,
  icon,
  variant = 'default'
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  };

  const validateFile = (file: File): boolean => {
    const fileName = file.name.toLowerCase();
    
    // Explicit rejection of .doc files
    if (fileName.endsWith('.doc')) {
      setLocalError("不支持旧版 Word 文件 (.doc)。请使用 .docx 或 PDF。");
      return false;
    }

    setLocalError(null);
    return true;
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (validateFile(file)) {
        processFile(file);
      }
    }
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      if (validateFile(file)) {
        processFile(file);
      }
    }
  };

  const processFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      
      const fileData: FileData = {
        file,
        previewUrl: URL.createObjectURL(file),
        base64: base64, // Full data URL
        mimeType: file.type
      };
      onFileSelected(fileData);
    };
    reader.readAsDataURL(file);
  };

  // Mini variant (for photos)
  if (variant === 'mini') {
    return (
      <div className="w-full">
        <label className="block text-sm font-medium text-slate-700 mb-2">{label}</label>
        {!currentFile ? (
          <div 
            className={`
              relative border-2 border-dashed rounded-xl p-4 transition-all text-center cursor-pointer hover:bg-slate-50 flex flex-col items-center justify-center gap-2 h-32
              ${dragActive ? 'border-blue-500 bg-blue-50' : 'border-slate-300'}
              ${localError ? 'border-red-300 bg-red-50' : ''}
            `}
            onDragEnter={handleDragOver}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            <input 
              type="file" 
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onChange={handleInputChange}
              accept={acceptedFileTypes}
            />
            <div className="bg-blue-50 text-blue-600 p-2 rounded-full">
              {icon || <ImageIcon size={20} />}
            </div>
            <div className="text-xs text-slate-500">
              <span className="font-semibold text-blue-600">点击上传</span> 或拖放照片
            </div>
          </div>
        ) : (
          <div className="relative border border-slate-200 rounded-xl p-3 flex items-center gap-3 bg-white h-32">
            <div className="w-20 h-20 shrink-0 rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
               {/* Show image preview if it's an image */}
               {currentFile.mimeType.startsWith('image/') ? (
                 <img src={currentFile.previewUrl} alt="预览" className="w-full h-full object-cover" />
               ) : (
                 <div className="w-full h-full flex items-center justify-center text-slate-400">
                   <ImageIcon size={24} />
                 </div>
               )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">
                {currentFile.file.name}
              </p>
              <p className="text-xs text-slate-500">
                {(currentFile.file.size / 1024 / 1024).toFixed(2)} MB
              </p>
            </div>
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onFileRemoved();
              }}
              className="p-1.5 hover:bg-slate-100 rounded-full text-slate-400 hover:text-red-500 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        )}
        {localError && (
          <p className="mt-2 text-xs text-red-600 flex items-center gap-1">
            <AlertTriangle size={12} /> {localError}
          </p>
        )}
      </div>
    );
  }

  // Default variant
  return (
    <div className="w-full">
      <label className="block text-sm font-medium text-slate-700 mb-2">{label}</label>
      
      {!currentFile ? (
        <div 
          className={`
            relative border-2 border-dashed rounded-xl p-8 transition-all text-center cursor-pointer hover:bg-slate-50
            ${dragActive ? 'border-blue-500 bg-blue-50' : 'border-slate-300'}
            ${localError ? 'border-red-300 bg-red-50' : ''}
          `}
          onDragEnter={handleDragOver}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <input 
            type="file" 
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            onChange={handleInputChange}
            accept={acceptedFileTypes}
          />
          
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
              {icon || <Upload size={24} />}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-700">
                <span className="text-blue-600">点击上传</span> 或拖放文件
              </p>
              <p className="text-xs text-slate-500 mt-1">{description}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative border border-slate-200 rounded-xl p-4 flex items-center gap-4 bg-white">
          <div className="w-12 h-12 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
             {currentFile.mimeType.startsWith('image/') ? (
               <img src={currentFile.previewUrl} className="w-full h-full object-cover rounded-lg" alt="预览" />
             ) : (
               <FileText size={24} />
             )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">
              {currentFile.file.name}
            </p>
            <p className="text-xs text-slate-500">
              {(currentFile.file.size / 1024 / 1024).toFixed(2)} MB
            </p>
          </div>
          <button 
            onClick={(e) => {
              e.stopPropagation();
              onFileRemoved();
            }}
            className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-red-500 transition-colors"
          >
            <X size={20} />
          </button>
        </div>
      )}
      
      {localError && (
        <p className="mt-2 text-sm text-red-600 flex items-center gap-1">
          <AlertTriangle size={16} /> {localError}
        </p>
      )}
    </div>
  );
};