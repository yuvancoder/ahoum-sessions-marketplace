import { ArrowLeft, ImagePlus, Video, MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate, useParams } from "react-router-dom";
import { sessionsApi } from "../api";
import { parseError } from "../api/client";
import { FieldError } from "../components/ProtectedRoute";
import { PageSpinner, Spinner } from "../components/Skeletons";
import { ErrorState } from "../components/States";
import { useAuth } from "../context/AuthContext";
import { useConfig } from "../context/ConfigContext";
import { categoryVisual } from "../lib/categories";
import { toLocalInputValue } from "../lib/format";

const EMPTY = {
  title: "",
  category: "",
  description: "",
  price: "0",
  duration_minutes: "60",
  capacity: "20",
  starts_at: "",
  is_online: true,
  location: "",
  status: "published",
};

export default function SessionForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { user } = useAuth();
  const { config } = useConfig();
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState(null);
  const [existingCover, setExistingCover] = useState("");
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(editing ? "loading" : "ready");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    sessionsApi.categories().then(({ data }) => setCategories(data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!editing) return;
    setStatus("loading");
    sessionsApi
      .get(id)
      .then(({ data }) => {
        if (!data.can_manage) {
          setLoadError("You can only edit sessions that you created.");
          setStatus("error");
          return;
        }
        setForm({
          title: data.title,
          category: data.category,
          description: data.description,
          price: String(Number(data.price)),
          duration_minutes: String(data.duration_minutes),
          capacity: String(data.capacity),
          starts_at: toLocalInputValue(data.starts_at),
          is_online: data.is_online,
          location: data.location || "",
          status: data.status,
        });
        setExistingCover(data.cover_url);
        setStatus("ready");
      })
      .catch((err) => {
        setLoadError(parseError(err).message);
        setStatus("error");
      });
  }, [editing, id]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const onPickCover = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Cover image must be smaller than 5 MB.");
      return;
    }
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    const fd = new FormData();
    fd.append("title", form.title);
    fd.append("category", form.category);
    fd.append("description", form.description);
    fd.append("price", form.price || "0");
    fd.append("duration_minutes", form.duration_minutes);
    fd.append("capacity", form.capacity);
    // datetime-local is local time; convert to ISO (UTC) for the API
    if (form.starts_at) fd.append("starts_at", new Date(form.starts_at).toISOString());
    fd.append("is_online", form.is_online ? "true" : "false");
    fd.append("location", form.location);
    fd.append("status", form.status);
    if (coverFile) fd.append("cover_image", coverFile);

    try {
      const { data } = editing ? await sessionsApi.update(id, fd) : await sessionsApi.create(fd);
      toast.success(editing ? "Session updated" : "Session published");
      navigate(`/sessions/${data.id}`);
    } catch (err) {
      const { message, fields } = parseError(err);
      setErrors(fields || {});
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (status === "loading") return <PageSpinner label="Loading session…" />;
  if (status === "error") {
    return <div className="container-page mt-16"><ErrorState message={loadError} onRetry={() => navigate(-1)} /></div>;
  }

  const Visual = categoryVisual(form.category).icon;

  return (
    <div className="container-page max-w-4xl pt-8">
      <Link to={editing ? `/sessions/${id}` : "/creator"} className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> {editing ? "Back to session" : "Back to creator studio"}
      </Link>
      <h1 className="text-3xl font-semibold">{editing ? "Edit session" : "Create a new session"}</h1>
      <p className="mt-2 text-sm text-ink-muted">
        {editing ? "Changes are visible to everyone immediately." : `Publishing as ${user.display_name}. You can save a draft and publish later.`}
      </p>

      <form onSubmit={onSubmit} className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]" noValidate>
        <div className="card space-y-5 p-6 sm:p-8">
          <label className="block">
            <span className="label">Title</span>
            <input className="input" value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={140} placeholder="e.g. Full Moon Sound Bath" required />
            <FieldError errors={errors} name="title" />
          </label>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="label">Practice</span>
              <select className="input" value={form.category} onChange={(e) => set("category", e.target.value)} required>
                <option value="">Choose a category</option>
                {categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
              <FieldError errors={errors} name="category" />
            </label>
            <label className="block">
              <span className="label">Start date & time</span>
              <input type="datetime-local" className="input" value={form.starts_at} onChange={(e) => set("starts_at", e.target.value)} required />
              <FieldError errors={errors} name="starts_at" />
            </label>
          </div>

          <label className="block">
            <span className="label">Description</span>
            <textarea
              className="input min-h-[160px] resize-y"
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="What will people experience? What should they bring?"
              required
            />
            <FieldError errors={errors} name="description" />
          </label>

          <div className="grid gap-5 sm:grid-cols-3">
            <label className="block">
              <span className="label">Price ({config?.currency?.toUpperCase() || "INR"})</span>
              <input type="number" min="0" step="0.01" className="input" value={form.price} onChange={(e) => set("price", e.target.value)} />
              <p className="mt-1 text-xs text-ink-muted">0 = free session</p>
              <FieldError errors={errors} name="price" />
            </label>
            <label className="block">
              <span className="label">Duration (minutes)</span>
              <input type="number" min="5" className="input" value={form.duration_minutes} onChange={(e) => set("duration_minutes", e.target.value)} />
              <FieldError errors={errors} name="duration_minutes" />
            </label>
            <label className="block">
              <span className="label">Capacity</span>
              <input type="number" min="1" className="input" value={form.capacity} onChange={(e) => set("capacity", e.target.value)} />
              <FieldError errors={errors} name="capacity" />
            </label>
          </div>

          <div>
            <span className="label">Format</span>
            <div className="inline-flex rounded-full border border-sand-200 bg-sand-100 p-1">
              {[
                [true, "Online", Video],
                [false, "In person", MapPin],
              ].map(([val, label, Icon]) => (
                <button
                  type="button"
                  key={String(val)}
                  onClick={() => set("is_online", val)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium ${form.is_online === val ? "bg-ink text-sand-50" : "text-ink-muted"}`}
                >
                  <Icon className="h-4 w-4" /> {label}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="label">{form.is_online ? "Meeting link / platform" : "Venue address"}</span>
            <input
              className="input"
              value={form.location}
              onChange={(e) => set("location", e.target.value)}
              placeholder={form.is_online ? "Google Meet, Zoom…" : "Indiranagar, Bengaluru"}
            />
            <FieldError errors={errors} name="location" />
          </label>
        </div>

        <aside className="space-y-5">
          <div className="card p-5">
            <span className="label">Cover image</span>
            <button type="button" onClick={() => fileRef.current?.click()} className="group relative block h-40 w-full overflow-hidden rounded-xl border-2 border-dashed border-sand-300 bg-sand-50 hover:border-saffron-400">
              {coverPreview || existingCover ? (
                <img src={coverPreview || existingCover} alt="Cover preview" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full flex-col items-center justify-center gap-2 text-ink-muted">
                  <Visual className="h-8 w-8 opacity-60" />
                  <span className="text-xs">Upload an image (optional)</span>
                </span>
              )}
              <span className="absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-black/70 shadow-soft"><ImagePlus className="h-4 w-4" /></span>
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onPickCover} />
            <p className="mt-2 text-xs text-ink-muted">PNG, JPG or WEBP · up to 5 MB · stored on MinIO</p>
            <FieldError errors={errors} name="cover_image" />
          </div>

          <div className="card p-5">
            <span className="label">Visibility</span>
            <select className="input" value={form.status} onChange={(e) => set("status", e.target.value)}>
              <option value="published">Published — visible in catalog</option>
              <option value="draft">Draft — only you can see it</option>
            </select>
          </div>

          <button className="btn-primary w-full" disabled={saving}>
            {saving && <Spinner />} {editing ? "Save changes" : "Publish session"}
          </button>
          <button type="button" className="btn-ghost w-full" onClick={() => navigate(-1)} disabled={saving}>Discard</button>
        </aside>
      </form>
    </div>
  );
}
