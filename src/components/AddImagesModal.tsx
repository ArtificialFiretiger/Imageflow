import {ChangeEvent, DragEvent, FormEvent, useRef, useState} from 'react';
import {AlertCircle, Link2, Loader2, Upload, X} from 'lucide-react';
import {SlideItem} from '../types/slideshow';
import {
  deriveTitleFromFilename,
  deriveTitleFromUrl,
  loadImage,
  readFileAsDataUrl,
  validateCorsReadableImage,
} from '../utils/imageSampler';

interface AddImagesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddSlides: (slides: SlideItem[]) => void;
}

export function AddImagesModal({
  isOpen,
  onClose,
  onAddSlides,
}: AddImagesModalProps) {
  const [tab, setTab] = useState<'upload' | 'url'>('upload');
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const processFiles = async (fileList: File[]) => {
    const imageFiles = fileList.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setError('Please select one or more image files (JPG, PNG, WebP, or GIF).');
      return;
    }

    setError(null);
    setIsLoading(true);
    const added: SlideItem[] = [];
    const failedNames: string[] = [];

    for (const file of imageFiles) {
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const img = await loadImage(dataUrl);
        added.push({
          id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: deriveTitleFromFilename(file.name),
          url: dataUrl,
          source: 'upload',
          aspectRatio: img.naturalWidth / Math.max(1, img.naturalHeight),
        });
      } catch {
        failedNames.push(file.name);
      }
    }

    setIsLoading(false);

    if (added.length > 0) {
      onAddSlides(added);
      if (failedNames.length === 0) {
        onClose();
      } else {
        setError(`Added ${added.length} image(s), could not read: ${failedNames.join(', ')}`);
      }
    } else {
      setError('Could not load the selected image file(s).');
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      void processFiles(files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    void processFiles(files);
  };

  const handleUrlSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError('Enter an image URL (https://...) to import.');
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(trimmed);
      if (!['http:', 'https:', 'data:'].includes(parsedUrl.protocol)) {
        throw new Error('Unsupported URL scheme');
      }
    } catch {
      setError('Please enter a valid http:// or https:// image URL.');
      return;
    }

    setError(null);
    setIsLoading(true);
    try {
      const {aspectRatio} = await validateCorsReadableImage(parsedUrl.href);
      const slide: SlideItem = {
        id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: titleInput.trim() || deriveTitleFromUrl(parsedUrl.href),
        url: parsedUrl.href,
        source: 'url',
        aspectRatio,
      };
      onAddSlides([slide]);
      setUrlInput('');
      setTitleInput('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not import image from this URL.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-images-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#11151e] border border-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/8">
          <h2
            id="add-images-title"
            className="text-base font-semibold text-white tracking-tight"
          >
            Add Images
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white/6">
            <button
              type="button"
              onClick={() => {
                setTab('upload');
                setError(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
                tab === 'upload'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Files
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('url');
                setError(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
                tab === 'url'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              From URL
            </button>
          </div>
        </div>

        <div className="p-6">
          {tab === 'upload' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              className={`rounded-xl border border-dashed p-8 text-center transition-colors ${
                isDragOver
                  ? 'border-amber-400 bg-amber-500/8'
                  : 'border-white/18 bg-white/[0.02]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />
              {isLoading ? (
                <div className="flex flex-col items-center py-4">
                  <Loader2 className="w-7 h-7 text-amber-400 animate-spin mb-3" />
                  <p className="text-sm text-slate-300">Reading image files...</p>
                </div>
              ) : (
                <>
                  <Upload className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                  <p className="text-sm font-medium text-white mb-1">
                    Drag and drop images here
                  </p>
                  <p className="text-xs text-slate-400 mb-5">
                    Select one or multiple JPG, PNG, WebP, or GIF files. Images stay local in your browser.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    Choose Images
                  </button>
                </>
              )}
            </div>
          ) : (
            <form onSubmit={handleUrlSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="image-url-input"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Image URL
                </label>
                <input
                  id="image-url-input"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/photo.jpg"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white/6 border border-white/12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="image-title-input"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Title (optional)
                </label>
                <input
                  id="image-title-input"
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Sunset Over the Bay"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-white/6 border border-white/12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 transition-colors"
                />
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                External URLs must allow cross-origin (CORS) pixel reading so 3D particles can sample colors from the image.
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-white/8 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Import Image
                </button>
              </div>
            </form>
          )}

          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg bg-rose-500/12 border border-rose-400/25 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
