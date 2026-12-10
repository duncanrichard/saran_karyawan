import { useEffect, useRef, useState } from "react";
import Select from "react-select";
import Echo from "laravel-echo";
import Pusher from "pusher-js";
import { Editor } from "@tinymce/tinymce-react";
import "tinymce/tinymce";
import "tinymce/icons/default";
import "tinymce/themes/silver";
import "tinymce/models/dom";
import "tinymce/skins/ui/oxide/skin.css";
import "tinymce/skins/content/default/content.css";
import "tinymce/plugins/advlist";
import "tinymce/plugins/autolink";
import "tinymce/plugins/charmap";
import "tinymce/plugins/code";
import "tinymce/plugins/fullscreen";
import "tinymce/plugins/help";
import "tinymce/plugins/link";
import "tinymce/plugins/lists";
import "tinymce/plugins/searchreplace";
import "tinymce/plugins/table";
import "tinymce/plugins/visualblocks";
import "tinymce/plugins/wordcount";
import { collectLoginActivity } from "./loginActivity";
import { responseHasText, sanitizeResponseHtml } from "./sanitizeResponseHtml";

const initialAccount = {
    first_name: "",
    last_name: "",
    username: "",
    email: "",
    password: "",
    password_confirmation: "",
    accesses: ["employee"],
    role_id: "",
    category_ids: [],
};

function headers() {
    return {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-CSRF-TOKEN":
            document.querySelector('meta[name="csrf-token"]')?.content ?? "",
    };
}

async function jsonRequest(url, options = {}) {
    const response = await fetch(url, {
        credentials: "same-origin",
        ...options,
        headers: { ...headers(), ...(options.headers ?? {}) },
    });
    const data = await response.json();
    if (!response.ok) {
        const error = new Error(
            Object.values(data.errors ?? {})
                .flat()
                .join(" ") ||
                data.message ||
                "Permintaan tidak dapat diproses.",
        );
        error.status = response.status;
        error.retryAfter = Number(response.headers.get("Retry-After") ?? 0);
        throw error;
    }
    return data;
}

function Notice({ children, type = "error" }) {
    if (!children) return null;
    return (
        <p
            className={`rounded-xl border px-4 py-3 text-sm leading-6 ${type === "error" ? "border-[#e8c4b3] bg-[#fff4ee] text-[#8e4129]" : "border-[#b7d2be] bg-[#edf7ef] text-[#255a37]"}`}
        >
            {children}
        </p>
    );
}

function NotificationMenu({
    notifications,
    onOpen,
    open,
    setOpen,
    unreadCount,
}) {
    const formatTime = (value) =>
        new Intl.DateTimeFormat("id-ID", {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        }).format(new Date(value));

    return (
        <div className="relative">
            <button
                aria-expanded={open}
                aria-haspopup="dialog"
                aria-label={
                    unreadCount
                        ? `${unreadCount} notifikasi belum dibaca`
                        : "Notifikasi"
                }
                className="relative flex min-h-11 items-center gap-2 rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6b1742]"
                onClick={() => setOpen((value) => !value)}
                type="button"
            >
                <span aria-hidden="true">◉</span>
                <span className="hidden sm:inline">Notifikasi</span>
                {unreadCount > 0 && (
                    <span
                        aria-label={`${unreadCount} belum dibaca`}
                        className="flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#b55234] px-1 text-xs font-bold text-white"
                    >
                        {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                )}
            </button>
            {open && (
                <section
                    aria-label="Notifikasi tiket"
                    className="fixed inset-x-3 top-[4.75rem] z-30 overflow-hidden rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6] shadow-xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[min(24rem,calc(100vw-2.5rem))]"
                >
                    <div className="border-b border-[#e0e7e1] px-4 py-3">
                        <h2 className="font-serif text-lg font-bold">
                            Notifikasi tiket
                        </h2>
                        <p className="mt-1 text-xs text-[#587068]">
                            Dikirim langsung melalui Reverb.
                        </p>
                    </div>
                    <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto sm:max-h-80">
                        {notifications.length ? (
                            notifications.map((notification) => (
                                <button
                                    className={`block w-full border-b border-[#e0e7e1] px-4 py-3 text-left last:border-b-0 hover:bg-[#edf3ee] ${notification.read_at ? "text-[#587068]" : "bg-[#fff8f2] text-[#183f37]"}`}
                                    key={notification.id}
                                    onClick={() => onOpen(notification)}
                                    type="button"
                                >
                                    <span className="block text-sm font-semibold">
                                        {notification.title}
                                    </span>
                                    <span className="mt-1 block text-sm leading-5">
                                        {notification.body}
                                    </span>
                                    <span className="mt-1 block text-xs">
                                        {formatTime(notification.created_at)}
                                    </span>
                                </button>
                            ))
                        ) : (
                            <p className="px-4 py-8 text-center text-sm text-[#587068]">
                                Belum ada notifikasi tiket.
                            </p>
                        )}
                    </div>
                </section>
            )}
        </div>
    );
}

function Login({ onLogin }) {
    const [credentials, setCredentials] = useState({
        username: "",
        password: "",
    });
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showLocalLogin, setShowLocalLogin] = useState(false);
    const [cooldown, setCooldown] = useState(0);

    useEffect(() => {
        if (cooldown <= 0) return undefined;

        const timer = window.setTimeout(
            () => setCooldown((seconds) => Math.max(0, seconds - 1)),
            1000,
        );

        return () => window.clearTimeout(timer);
    }, [cooldown]);

    const submit = async (event) => {
        event.preventDefault();
        if (cooldown > 0) return;
        setLoading(true);
        setError("");
        try {
            const activity = await collectLoginActivity();
            const result = await jsonRequest("/management/auth/login", {
                method: "POST",
                body: JSON.stringify({ ...credentials, activity }),
            });

            onLogin(result.user);
        } catch (exception) {
            if (exception.status === 429) {
                setCooldown(Math.max(1, exception.retryAfter || 30));
            } else {
                setError(exception.message);
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="min-h-screen bg-[#0b0d14] px-5 py-8 text-[#f7f7f2] sm:px-10 sm:py-12">
            <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-5xl gap-10 lg:grid-cols-[1fr_0.9fr] lg:items-center">
                <section>
                    <p className="text-sm font-semibold tracking-[0.14em] text-[#f3c2aa]">
                        SUARA KARYAWAN
                    </p>
                    <h1 className="mt-4 max-w-lg font-serif text-5xl font-bold leading-[0.96] sm:text-6xl">
                        Management suara karyawan.
                    </h1>
                    <p className="mt-6 max-w-md text-base leading-8 text-[#c9d1dd]">
                        Tinjau semua tiket, berikan respons, dan kelola kategori
                        suara dari satu area yang aman.
                    </p>
                </section>
                <section className="rounded-[1.75rem] border border-[#344875] bg-[#111a31] p-6 shadow-[0_24px_55px_rgba(0,0,0,0.28)] sm:p-9">
                    <p className="text-xs font-bold tracking-[0.14em] text-[#f3c2aa]">
                        LOGIN MANAGEMENT
                    </p>
                    <h2 className="mt-3 font-serif text-3xl font-bold">
                        Masuk
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-[#c9d1dd]">
                        Gunakan akun Satu DSI untuk masuk. Login langsung tersedia
                        untuk akun yang sudah memiliki password sistem.
                    </p>
                    <div className="mt-6 grid gap-4">
                        {!showLocalLogin && <a
                            className="flex min-h-12 items-center justify-center rounded-xl bg-[#f3c2aa] px-5 text-sm font-bold text-[#1e2534] hover:bg-[#ffe1d2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3c2aa]"
                            href="/auth/keycloak/redirect?portal=management"
                        >
                            Masuk dengan Satu DSI
                        </a>}
                        <button
                            aria-expanded={showLocalLogin}
                            className="min-h-12 cursor-pointer rounded-xl border border-[#f3c2aa] px-5 text-sm font-bold text-[#f3c2aa] hover:bg-[#182442] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3c2aa]"
                            onClick={() => setShowLocalLogin((visible) => !visible)}
                            type="button"
                        >
                            {showLocalLogin ? "Tutup login langsung" : "Masuk dengan Akun Sistem"}
                        </button>
                        {showLocalLogin && <form className="grid gap-5 border-t border-[#344875] pt-5" onSubmit={submit}>
                            <p className="text-sm font-semibold text-[#c9d1dd]">Login dengan username dan password sistem</p>
                            <Notice>
                                {cooldown > 0
                                    ? `Terlalu banyak percobaan. Silakan tunggu ${cooldown} detik sebelum mencoba lagi.`
                                    : error}
                            </Notice>
                            <label className="grid gap-2 text-sm font-semibold">
                            Username
                            <input
                                autoComplete="username"
                                className="min-h-12 rounded-xl border border-[#526b9f] bg-[#0b1123] px-3 font-normal text-white outline-none focus:border-[#f3c2aa] focus:ring-2 focus:ring-[#f3c2aa]/30"
                                onChange={(event) =>
                                    setCredentials({
                                        ...credentials,
                                        username: event.target.value,
                                    })
                                }
                                value={credentials.username}
                            />
                        </label>
                        <label className="grid gap-2 text-sm font-semibold">
                            Password
                            <span className="flex overflow-hidden rounded-xl border border-[#526b9f] bg-[#0b1123] focus-within:border-[#f3c2aa] focus-within:ring-2 focus-within:ring-[#f3c2aa]/30">
                                <input
                                    autoComplete="current-password"
                                    className="min-h-12 min-w-0 flex-1 bg-transparent px-3 font-normal text-white outline-none"
                                    onChange={(event) =>
                                        setCredentials({
                                            ...credentials,
                                            password: event.target.value,
                                        })
                                    }
                                    type={showPassword ? "text" : "password"}
                                    value={credentials.password}
                                />
                                <button
                                    aria-label={
                                        showPassword
                                            ? "Sembunyikan password"
                                            : "Tampilkan password"
                                    }
                                    className="min-h-12 border-l border-[#526b9f] px-4 text-sm font-semibold text-[#f3c2aa] hover:bg-[#182442]"
                                    onClick={() =>
                                        setShowPassword((visible) => !visible)
                                    }
                                    type="button"
                                >
                                    {showPassword ? "Sembunyikan" : "Lihat"}
                                </button>
                            </span>
                        </label>

                        <button
                            className="min-h-12 rounded-xl bg-[#f3c2aa] px-5 text-sm font-bold text-[#1e2534] hover:bg-[#ffe1d2] disabled:cursor-not-allowed disabled:opacity-60"
                            disabled={loading || cooldown > 0}
                            type="submit"
                        >
                            {cooldown > 0
                                ? `Tunggu ${cooldown} detik`
                                : loading
                                ? "Memeriksa akun..."
                                : "Masuk ke Management"}
                        </button>
                    </form>}
                    <a
                        className="flex min-h-12 items-center justify-center rounded-xl border border-[#526b9f] px-5 text-sm font-bold text-[#f7f7f2] hover:bg-[#182442] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3c2aa]"
                        href="/"
                    >
                        Masuk sebagai Employee
                    </a>
                    </div>
                </section>
            </div>
        </main>
    );
}

const responseEditorConfig = {
    branding: false,
    content_css: false,
    content_style:
        "body { font-family: Arial, sans-serif; font-size: 14px; color: #183f37; }",
    height: 280,
    license_key: "gpl",
    menubar: false,
    placeholder: "Tulis jawaban atau tindak lanjut untuk karyawan.",
    plugins:
        "advlist autolink charmap code fullscreen help link lists searchreplace table visualblocks wordcount",
    skin: false,
    toolbar:
        "undo redo | blocks | bold italic underline strikethrough | alignleft aligncenter alignright alignjustify | bullist numlist outdent indent | link table blockquote | removeformat code fullscreen",
    toolbar_mode: "sliding",
};

function TicketDetailPage({
    departments,
    onBack,
    onDeleteReply,
    onLoadKnowledge,
    onReply,
    onUpdateReply,
    ticket,
}) {
    const [reply, setReply] = useState("");
    const [saving, setSaving] = useState(false);
    const [editingMessageId, setEditingMessageId] = useState(null);
    const [editingReply, setEditingReply] = useState("");
    const [savingMessageId, setSavingMessageId] = useState(null);
    const [publishAsKnowledge, setPublishAsKnowledge] = useState(false);
    const [departmentIds, setDepartmentIds] = useState([]);
    const [departmentSearch, setDepartmentSearch] = useState("");
    const [knowledgeArticles, setKnowledgeArticles] = useState([]);
    const [knowledgeQuery, setKnowledgeQuery] = useState("");
    const [knowledgeSearch, setKnowledgeSearch] = useState("");
    const [knowledgeLoading, setKnowledgeLoading] = useState(false);
    const [knowledgeError, setKnowledgeError] = useState("");
    const [sendingKnowledgeId, setSendingKnowledgeId] = useState(null);
    const departmentOptions = departments.map((department) => ({
        value: department.id,
        label: `${department.name} (${department.code})`,
    }));
    const visibleDepartmentOptions =
        departmentSearch.trim().length >= 2
            ? departmentOptions.filter((option) =>
                  option.label
                      .toLocaleLowerCase("id-ID")
                      .includes(departmentSearch.trim().toLocaleLowerCase("id-ID")),
              )
            : [];

    useEffect(() => {
        const closeWithEscape = (event) => {
            if (event.key === "Escape") onBack();
        };
        window.addEventListener("keydown", closeWithEscape);
        return () => window.removeEventListener("keydown", closeWithEscape);
    }, [onBack]);

    useEffect(() => {
        if (!knowledgeSearch) {
            setKnowledgeArticles([]);
            setKnowledgeError("");
            setKnowledgeLoading(false);
            return undefined;
        }

        let active = true;
        setKnowledgeLoading(true);
        setKnowledgeError("");
        onLoadKnowledge(ticket.id, knowledgeSearch.query)
            .then((articles) => {
                if (active) setKnowledgeArticles(articles ?? []);
            })
            .catch((exception) => {
                if (active) setKnowledgeError(exception.message);
            })
            .finally(() => {
                if (active) setKnowledgeLoading(false);
            });
        return () => {
            active = false;
        };
    }, [knowledgeSearch, ticket.id]);

    const searchKnowledge = () => {
        if (!knowledgeQuery.trim()) {
            setKnowledgeSearch("");
            setKnowledgeError("Masukkan kata kunci untuk mencari Knowledge.");
            return;
        }
        setKnowledgeSearch({ query: knowledgeQuery.trim() });
    };

    const sendReply = async (event) => {
        event.preventDefault();
        if (!responseHasText(reply)) return;
        setSaving(true);
        const sent = await onReply(ticket.id, sanitizeResponseHtml(reply), {
            publish_as_knowledge: publishAsKnowledge,
            department_ids: departmentIds,
        });
        if (sent) {
            setReply("");
            setPublishAsKnowledge(false);
            setDepartmentIds([]);
            onBack();
        }
        setSaving(false);
    };

    const sendKnowledgeReply = async (article) => {
        setSendingKnowledgeId(article.id);
        const sent = await onReply(ticket.id, article.answer, {});
        if (sent) onBack();
        setSendingKnowledgeId(null);
    };

    const saveEditedReply = async (messageId) => {
        if (!responseHasText(editingReply)) return;
        setSavingMessageId(messageId);
        const saved = await onUpdateReply(
            ticket.id,
            messageId,
            sanitizeResponseHtml(editingReply),
        );
        if (saved) {
            setEditingMessageId(null);
            setEditingReply("");
        }
        setSavingMessageId(null);
    };

    const deleteReply = async (messageId) => {
        if (!window.confirm("Hapus respons ini? Knowledge terkait juga akan dihapus.")) return;
        setSavingMessageId(messageId);
        const deleted = await onDeleteReply(ticket.id, messageId);
        if (deleted && editingMessageId === messageId) {
            setEditingMessageId(null);
            setEditingReply("");
        }
        setSavingMessageId(null);
    };

    return (
        <section
            aria-label={`Tiket ${ticket.ticket_number}`}
            className="mx-auto w-full max-w-6xl py-1"
        >
            <div className="rounded-[1.5rem] border border-[#d4ddd6] bg-[#fbfaf6] p-5 shadow-[0_15px_35px_rgba(43,65,57,0.06)] sm:p-8">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <p className="text-xs font-bold tracking-wide text-[#b55234]">
                            {ticket.ticket_number}
                        </p>
                        <h2 className="mt-2 font-serif text-3xl font-bold">
                            {ticket.title}
                        </h2>
                    </div>
                    <button
                        aria-label="Kembali ke semua tiket"
                        className="min-h-11 rounded-xl border border-[#aebfb6] px-4 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]"
                        onClick={onBack}
                        type="button"
                    >
                        ← Kembali
                    </button>
                </div>
                <div className="mt-6 flex flex-wrap gap-2">
                    <span className="rounded-full bg-[#edf3ee] px-3 py-1 text-xs font-bold text-[#315b50]">
                        {ticket.is_anonymous
                            ? "Anonim"
                            : `${ticket.submitted_by?.first_name ?? "Karyawan"} ${ticket.submitted_by?.last_name ?? ""}`}
                    </span>
                </div>
                <div className="mt-6 grid gap-4 border-y border-[#e0e7e1] py-5 sm:grid-cols-2">
                    <p className="text-sm">
                        <span className="block text-xs text-[#6c8179]">
                            Kategori
                        </span>
                        <span className="mt-1 block font-semibold">
                            {ticket.category?.name}
                        </span>
                    </p>
                    <p className="text-sm">
                        <span className="block text-xs text-[#6c8179]">
                            Dikirim
                        </span>
                        <span className="mt-1 block font-semibold">
                            {new Date(ticket.submitted_at).toLocaleString(
                                "id-ID",
                            )}
                        </span>
                    </p>
                </div>
                <div className="mt-6 text-sm leading-7 text-[#49665d] [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6" dangerouslySetInnerHTML={{ __html: ticket.details }} />
                {ticket.attachments?.length > 0 && (
                    <div className="mt-6 flex flex-wrap gap-2">
                        {ticket.attachments.map((attachment) => (
                            <a
                                className="inline-flex min-h-11 items-center rounded-lg bg-[#edf3ee] px-3 text-sm font-semibold text-[#315b50] hover:bg-[#dcebe1]"
                                href={attachment.url_system}
                                key={attachment.id}
                                rel="noreferrer"
                                target="_blank"
                            >
                                Buka {attachment.original_name}
                            </a>
                        ))}
                    </div>
                )}
                <section className="mt-7">
                    <h3 className="font-serif text-2xl font-bold">
                        Respons Management
                    </h3>
                    <div className="mt-4 grid gap-3">
                        {ticket.messages?.length === 0 ? (
                            <p className="text-sm text-[#587068]">
                                Belum ada respons untuk tiket ini.
                            </p>
                        ) : (
                            ticket.messages?.map((message) => (
                                <article
                                    className="rounded-xl border border-[#d4ddd6] bg-white p-4"
                                    key={message.id}
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <p className="text-xs font-bold text-[#315b50]">
                                            {message.sender?.first_name ??
                                                "Management"}{" "}
                                            {message.sender?.last_name ?? ""}
                                        </p>
                                        <div className="flex gap-2">
                                            <button
                                                className="min-h-9 rounded-lg border border-[#aebfb6] px-3 text-xs font-semibold text-[#315b50] hover:bg-[#edf3ee] disabled:opacity-60"
                                                disabled={savingMessageId === message.id}
                                                onClick={() => {
                                                    setEditingMessageId(message.id);
                                                    setEditingReply(message.body);
                                                }}
                                                type="button"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                className="min-h-9 rounded-lg border border-[#d8aaa0] px-3 text-xs font-semibold text-[#9b3b2a] hover:bg-[#fff4ee] disabled:opacity-60"
                                                disabled={savingMessageId === message.id}
                                                onClick={() => deleteReply(message.id)}
                                                type="button"
                                            >
                                                Hapus
                                            </button>
                                        </div>
                                    </div>
                                    {editingMessageId === message.id ? (
                                        <div className="mt-3 grid gap-3">
                                            <Editor
                                                init={responseEditorConfig}
                                                licenseKey="gpl"
                                                onEditorChange={setEditingReply}
                                                value={editingReply}
                                            />
                                            <div className="flex flex-wrap gap-2">
                                                <button
                                                    className="min-h-10 rounded-lg bg-[#183f37] px-3 text-sm font-semibold text-white hover:bg-[#315b50] disabled:opacity-60"
                                                    disabled={
                                                        savingMessageId === message.id ||
                                                        !responseHasText(editingReply)
                                                    }
                                                    onClick={() => saveEditedReply(message.id)}
                                                    type="button"
                                                >
                                                    Simpan perubahan
                                                </button>
                                                <button
                                                    className="min-h-10 rounded-lg border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]"
                                                    disabled={savingMessageId === message.id}
                                                    onClick={() => {
                                                        setEditingMessageId(null);
                                                        setEditingReply("");
                                                    }}
                                                    type="button"
                                                >
                                                    Batal
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div
                                            className="mt-2 text-sm leading-6 text-[#49665d] [&_blockquote]:border-l-4 [&_blockquote]:border-[#aebfb6] [&_blockquote]:pl-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[#d4ddd6] [&_td]:p-2 [&_th]:border [&_th]:border-[#d4ddd6] [&_th]:bg-[#edf3ee] [&_th]:p-2 [&_ul]:list-disc [&_ul]:pl-6"
                                            dangerouslySetInnerHTML={{
                                                __html: sanitizeResponseHtml(message.body),
                                            }}
                                        />
                                    )}
                                </article>
                            ))
                        )}
                    </div>
                    <section className="mt-6 rounded-xl border border-[#d4ddd6] bg-[#edf3ee] p-4" aria-labelledby="knowledge-reply-title">
                        <h4 className="font-semibold text-[#183f37]" id="knowledge-reply-title">
                            Gunakan jawaban dari Knowledge
                        </h4>
                        <p className="mt-1 text-sm leading-6 text-[#587068]">
                            Cari berdasarkan kata kunci dari semua kategori, lalu pilih jawaban yang relevan. Jawaban dikirim apa adanya dan artikel sumber tidak diubah.
                        </p>
                        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                            <label className="sr-only" htmlFor="knowledge-search">
                                Cari Knowledge
                            </label>
                            <input
                                className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#aebfb6] bg-white px-3 text-sm text-[#183f37] placeholder:text-[#587068] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b50]"
                                id="knowledge-search"
                                onChange={(event) => setKnowledgeQuery(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter") {
                                        event.preventDefault();
                                        searchKnowledge();
                                    }
                                }}
                                placeholder="Cari kata kunci, misalnya: lampu ruang kerja"
                                type="search"
                                value={knowledgeQuery}
                            />
                            <button
                                className="min-h-11 rounded-lg bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50] disabled:cursor-not-allowed disabled:opacity-60"
                                disabled={!knowledgeQuery.trim()}
                                onClick={searchKnowledge}
                                type="button"
                            >
                                Cari
                            </button>
                        </div>
                        {knowledgeError ? (
                            <p className="mt-3 rounded-lg border border-[#e8c4b3] bg-[#fff4ee] px-3 py-2 text-sm text-[#9b3b2a]">
                                {knowledgeError}
                            </p>
                        ) : knowledgeLoading ? (
                            <p className="mt-3 text-sm text-[#587068]">Memuat Knowledge...</p>
                        ) : knowledgeSearch && knowledgeArticles.length ? (
                            <ul className="mt-3 grid gap-3">
                                {knowledgeArticles.map((article) => (
                                    <li key={article.id}>
                                        <details
                                            className="group rounded-lg border border-[#c7d5ca] bg-white"
                                        >
                                            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-4 px-3 py-2.5 font-semibold text-[#183f37] marker:content-none">
                                                <span>{(article.title || article.question).replaceAll("&nbsp;", " ")}</span>
                                                <span aria-hidden="true" className="text-xl text-[#315b50] group-open:hidden">+</span>
                                                <span aria-hidden="true" className="hidden text-xl text-[#315b50] group-open:inline">−</span>
                                            </summary>
                                            <div className="border-t border-[#e0e7e1] px-3 py-3">
                                                <p className="text-xs font-semibold text-[#587068]">
                                                    Kategori: {article.category_name}
                                                </p>
                                                {article.title && (
                                                    <p className="mt-2 text-sm font-bold leading-6 text-[#183f37]">
                                                        {article.question.replaceAll("&nbsp;", " ")}
                                                    </p>
                                                )}
                                                <div
                                                    className={`${article.title ? "mt-3" : ""} text-sm leading-6 text-[#49665d] [&_blockquote]:border-l-4 [&_blockquote]:border-[#aebfb6] [&_blockquote]:pl-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[#d4ddd6] [&_td]:p-2 [&_th]:border [&_th]:border-[#d4ddd6] [&_th]:bg-[#edf3ee] [&_th]:p-2 [&_ul]:list-disc [&_ul]:pl-6`}
                                                    dangerouslySetInnerHTML={{
                                                        __html: sanitizeResponseHtml(article.answer),
                                                    }}
                                                />
                                                <button
                                                    className="mt-3 min-h-11 rounded-lg bg-[#183f37] px-3 text-sm font-semibold text-white hover:bg-[#315b50] disabled:cursor-not-allowed disabled:opacity-60"
                                                    disabled={sendingKnowledgeId !== null || saving}
                                                    onClick={() => sendKnowledgeReply(article)}
                                                    type="button"
                                                >
                                                    {sendingKnowledgeId === article.id ? "Mengirim..." : "Kirim jawaban ini"}
                                                </button>
                                            </div>
                                        </details>
                                    </li>
                                ))}
                            </ul>
                        ) : knowledgeSearch ? (
                            <p className="mt-3 text-sm text-[#587068]">Belum ada Knowledge yang cocok dengan kata kunci tersebut. Coba kata kunci lain atau tulis respons manual di bawah.</p>
                        ) : (
                            <p className="mt-3 text-sm text-[#587068]">Masukkan kata kunci untuk menampilkan pertanyaan dan jawaban Knowledge.</p>
                        )}
                    </section>
                    <form className="mt-4 grid gap-3" onSubmit={sendReply}>
                        <div className="grid gap-2 text-sm font-semibold">
                            Tulis respons
                            <Editor
                                init={responseEditorConfig}
                                licenseKey="gpl"
                                onEditorChange={setReply}
                                value={reply}
                            />
                        </div>
                        <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[#d4ddd6] bg-white px-3 text-sm font-semibold text-[#315b50]">
                            <input
                                checked={publishAsKnowledge}
                                onChange={(event) => {
                                    setPublishAsKnowledge(event.target.checked);
                                    if (!event.target.checked) setDepartmentIds([]);
                                }}
                                type="checkbox"
                            />
                            Jadikan pertanyaan ini sebagai Knowledge
                        </label>
                        <div className="grid gap-2 rounded-xl border border-[#d4ddd6] bg-[#edf3ee] p-3">
                            <label
                                className="text-sm font-semibold text-[#315b50]"
                                id="knowledge-departments-label"
                            >
                                Tag Knowledge
                            </label>
                            <Select
                                aria-labelledby="knowledge-departments-label"
                                classNamePrefix="role-select"
                                closeMenuOnSelect={false}
                                inputId="knowledge-departments"
                                isMulti
                                noOptionsMessage={() =>
                                    departmentSearch.trim().length < 2
                                        ? "Ketik minimal 2 huruf untuk mencari tag."
                                        : "Tag tidak ditemukan."
                                }
                                onInputChange={(inputValue, { action }) => {
                                    if (action === "input-change")
                                        setDepartmentSearch(inputValue);
                                    return inputValue;
                                }}
                                onMenuClose={() => setDepartmentSearch("")}
                                onMenuOpen={() => setDepartmentSearch("")}
                                onChange={(options) => {
                                    const ids = (options ?? []).map(
                                        (option) => option.value,
                                    );
                                    setDepartmentIds(ids);
                                    if (ids.length) setPublishAsKnowledge(true);
                                }}
                                options={visibleDepartmentOptions}
                                placeholder="Pilih satu atau lebih tag..."
                                value={departmentOptions.filter((option) =>
                                    departmentIds.includes(option.value),
                                )}
                            />
                            <p className="text-xs leading-5 text-[#587068]">
                                Tag membantu mengelompokkan Knowledge. Tag tidak membatasi siapa yang dapat mencarinya.
                            </p>
                        </div>
                        <button
                            className="min-h-11 justify-self-start rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50] disabled:opacity-60"
                            disabled={
                                saving ||
                                !responseHasText(reply)
                            }
                            type="submit"
                        >
                            Kirim respons
                        </button>
                    </form>
                </section>
            </div>
        </section>
    );
}

function MasterKnowledge({ categories, departments }) {
    const emptyForm = { category_id: "", title: "", question: "", answer: "", department_ids: [] };
    const [articles, setArticles] = useState([]);
    const [form, setForm] = useState(emptyForm);
    const [editingId, setEditingId] = useState(null);
    const [query, setQuery] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("");
    const [page, setPage] = useState(1);
    const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [notice, setNotice] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const departmentOptions = departments.map((department) => ({
        value: department.id,
        label: `${department.name} (${department.code})`,
    }));
    const categoryFilterOptions = [
        { value: "", label: "Semua kategori" },
        ...categories.map((category) => ({
            value: category.id,
            label: category.name,
        })),
    ];

    const loadArticles = async (targetPage = page) => {
        const params = new URLSearchParams({ page: String(targetPage) });
        if (query.trim()) params.set("q", query.trim());
        if (categoryFilter) params.set("category_id", categoryFilter);
        try {
            setError("");
            const data = await jsonRequest(`/management/knowledge?${params.toString()}`);
            setArticles(data.articles ?? []);
            setPagination(data.pagination ?? { current_page: 1, last_page: 1, total: 0 });
        } catch (exception) {
            setError(exception.message);
        }
    };

    useEffect(() => {
        setPage(1);
        loadArticles(1);
    }, [categoryFilter]);

    const saveArticle = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
            await jsonRequest(
                editingId ? `/management/knowledge/${editingId}` : "/management/knowledge",
                {
                    method: editingId ? "PATCH" : "POST",
                    body: JSON.stringify(form),
                },
            );
            setNotice(editingId ? "Knowledge berhasil diperbarui." : "Knowledge berhasil ditambahkan.");
            setForm(emptyForm);
            setEditingId(null);
            await loadArticles();
        } catch (exception) {
            setError(exception.message);
        } finally {
            setSaving(false);
        }
    };

    const editArticle = (article) => {
        setEditingId(article.id);
        setForm({
            category_id: article.category_id,
            title: article.title ?? "",
            question: article.question,
            answer: article.answer,
            department_ids: article.department_ids ?? [],
        });
        setNotice("");
        setError("");
    };

    const deleteArticle = async (article) => {
        if (!window.confirm(`Hapus Knowledge “${article.title || article.question}”?`)) return;
        try {
            await jsonRequest(`/management/knowledge/${article.id}`, { method: "DELETE" });
            setNotice("Knowledge berhasil dihapus.");
            if (editingId === article.id) {
                setEditingId(null);
                setForm(emptyForm);
            }
            await loadArticles();
        } catch (exception) {
            setError(exception.message);
        }
    };

    return (
        <section>
            <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">MASTER DATA</p>
            <h1 className="mt-2 font-serif text-4xl font-bold">Master Knowledge</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#587068]">
                Kelola pertanyaan dan jawaban yang dapat digunakan kembali saat merespons tiket.
            </p>
            <Notice type="success">{notice}</Notice>
            <Notice>{error}</Notice>
            <div className="mt-7 grid gap-6 xl:grid-cols-[minmax(20rem,0.8fr)_minmax(0,1.2fr)]">
                <form className="grid h-fit gap-4 rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6] p-5" onSubmit={saveArticle}>
                    <div>
                        <h2 className="font-serif text-2xl font-bold">{editingId ? "Edit Knowledge" : "Tambah Knowledge"}</h2>
                        <p className="mt-1 text-sm text-[#587068]">Pilih kategori lalu isi pertanyaan dan jawabannya.</p>
                    </div>
                    <label className="grid gap-1.5 text-sm font-semibold text-[#49665d]"><span>Kategori <span aria-hidden="true" className="text-red-600">*</span><span className="sr-only">wajib diisi</span></span>
                        <select className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 font-normal text-[#183f37]" required value={form.category_id} onChange={(event) => setForm({ ...form, category_id: event.target.value })}>
                            <option value="">Pilih kategori</option>
                            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                        </select>
                    </label>
                    <label className="grid gap-1.5 text-sm font-semibold text-[#49665d]">Judul
                        <input className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 font-normal text-[#183f37]" maxLength="255" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Contoh: Pengajuan seragam kerja" />
                    </label>
                    <label className="grid gap-1.5 text-sm font-semibold text-[#49665d]"><span>Pertanyaan <span aria-hidden="true" className="text-red-600">*</span><span className="sr-only">wajib diisi</span></span>
                        <textarea className="min-h-24 rounded-xl border border-[#aebfb6] bg-white px-3 py-2 font-normal text-[#183f37]" required value={form.question} onChange={(event) => setForm({ ...form, question: event.target.value })} />
                    </label>
                    <div className="grid gap-1.5 rounded-xl border border-[#d4ddd6] bg-[#edf3ee] p-3">
                        <label className="text-sm font-semibold text-[#315b50]" id="master-knowledge-departments-label">Tag Knowledge</label>
                        <Select
                            aria-labelledby="master-knowledge-departments-label"
                            classNamePrefix="role-select"
                            closeMenuOnSelect={false}
                            inputId="master-knowledge-departments"
                            isMulti
                            noOptionsMessage={() => "Tag tidak ditemukan."}
                            onChange={(options) => setForm({ ...form, department_ids: (options ?? []).map((option) => option.value) })}
                            options={departmentOptions}
                            placeholder="Pilih satu atau lebih tag..."
                            value={departmentOptions.filter((option) => form.department_ids.includes(option.value))}
                        />
                        <p className="text-xs leading-5 text-[#587068]">Pilih tag yang terkait, misalnya HRD. Tag tidak membatasi hasil pencarian karyawan.</p>
                    </div>
                    <label className="grid gap-1.5 text-sm font-semibold text-[#49665d]"><span>Jawaban <span aria-hidden="true" className="text-red-600">*</span><span className="sr-only">wajib diisi</span></span>
                        <Editor
                            init={responseEditorConfig}
                            licenseKey="gpl"
                            onEditorChange={(value) => setForm({ ...form, answer: value })}
                            value={form.answer}
                        />
                    </label>
                    <div className="flex flex-wrap gap-2">
                        <button className="min-h-11 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50] disabled:opacity-60" disabled={saving} type="submit">{saving ? "Menyimpan..." : editingId ? "Simpan perubahan" : "Tambah Knowledge"}</button>
                        {editingId && <button className="min-h-11 rounded-xl border border-[#aebfb6] px-4 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]" type="button" onClick={() => { setEditingId(null); setForm(emptyForm); }}>Batal</button>}
                    </div>
                </form>
                <section className="min-w-0 rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6] p-5">
                    <div className="flex flex-col gap-3 sm:flex-row">
                        <input className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm text-[#183f37]" placeholder="Cari pertanyaan atau jawaban..." value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); loadArticles(); } }} />
                        <Select
                            className="w-full sm:w-52"
                            classNamePrefix="role-select"
                            inputId="knowledge-category-filter"
                            isSearchable
                            noOptionsMessage={() => "Kategori tidak ditemukan."}
                            onChange={(option) => setCategoryFilter(option?.value ?? "")}
                            options={categoryFilterOptions}
                            placeholder="Pilih kategori"
                            value={categoryFilterOptions.find((option) => option.value === categoryFilter)}
                        />
                        <button className="min-h-11 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50]" type="button" onClick={() => { setPage(1); loadArticles(1); }}>Cari</button>
                    </div>
                    <div className="mt-5 grid gap-3">
                        {articles.length ? articles.map((article) => (
                            <article className="rounded-xl border border-[#d4ddd6] bg-white p-4" key={article.id}>
                                <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold text-[#8a5b13]">{article.category_name}</p><h2 className="mt-1 font-semibold text-[#183f37]">{article.title || article.question}</h2></div><div className="flex gap-2"><button className="min-h-9 rounded-lg border border-[#aebfb6] px-3 text-xs font-semibold text-[#315b50] hover:bg-[#edf3ee]" type="button" onClick={() => editArticle(article)}>Edit</button><button className="min-h-9 rounded-lg border border-[#d8aaa0] px-3 text-xs font-semibold text-[#9b3b2a] hover:bg-[#fff4ee]" type="button" onClick={() => deleteArticle(article)}>Hapus</button></div></div>
                                {article.title && <p className="mt-3 font-bold text-[#183f37]">{article.question}</p>}
                                <div className="mt-3 flex flex-wrap gap-1.5">
                                    {article.departments?.length ? article.departments.map((tag) => <span className="rounded-full bg-[#edf3ee] px-2.5 py-1 text-xs font-semibold text-[#315b50]" key={tag.id}>{tag.name}</span>) : <span className="rounded-full bg-[#f3f0e9] px-2.5 py-1 text-xs font-semibold text-[#587068]">Tanpa tag</span>}
                                </div>
                                <div
                                    className="mt-2 text-sm leading-6 text-[#49665d] [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6"
                                    dangerouslySetInnerHTML={{
                                        __html: sanitizeResponseHtml(article.answer),
                                    }}
                                />
                            </article>
                        )) : <p className="py-10 text-center text-sm text-[#587068]">Belum ada Knowledge pada kategori yang tersedia.</p>}
                    </div>
                    {pagination.last_page > 1 && (
                        <nav aria-label="Halaman Knowledge" className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#d4ddd6] pt-4">
                            <p className="text-sm text-[#587068]">Halaman {pagination.current_page} dari {pagination.last_page} · {pagination.total} Knowledge</p>
                            <div className="flex gap-2">
                                <button className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] disabled:cursor-not-allowed disabled:opacity-50" disabled={pagination.current_page === 1} type="button" onClick={() => { const nextPage = page - 1; setPage(nextPage); loadArticles(nextPage); }}>Sebelumnya</button>
                                <button className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] disabled:cursor-not-allowed disabled:opacity-50" disabled={pagination.current_page === pagination.last_page} type="button" onClick={() => { const nextPage = page + 1; setPage(nextPage); loadArticles(nextPage); }}>Berikutnya</button>
                            </div>
                        </nav>
                    )}
                </section>
            </div>
        </section>
    );
}

function ComplaintDiagram({ categories }) {
    const max = Math.max(
        ...categories.map((category) => Number(category.total)),
        1,
    );

    if (!categories.length)
        return (
            <p className="mt-6 text-sm text-[#587068]">
                Belum ada data kategori.
            </p>
        );

    return (
        <div className="mt-6">
            <ol className="grid gap-3" aria-label="Jumlah tiket per kategori">
                {categories.map((category) => {
                    const total = Number(category.total) || 0;
                    const barWidth = total
                        ? Math.max((total / max) * 100, 5)
                        : 0;

                    return (
                        <li
                            className="grid grid-cols-[minmax(5.5rem,0.9fr)_minmax(0,1.1fr)_1.5rem] items-center gap-2 sm:grid-cols-[minmax(7rem,0.9fr)_minmax(0,1.1fr)_2rem] sm:gap-3"
                            key={category.id}
                        >
                            <span className="break-words text-xs leading-4 text-[#49665d] sm:text-sm">
                                {category.name}
                            </span>
                            <div
                                aria-hidden="true"
                                className="h-7 overflow-hidden rounded-md bg-[#edf3ee]"
                            >
                                <div
                                    className="h-full rounded-md bg-[#b55234]"
                                    style={{ width: `${barWidth}%` }}
                                />
                            </div>
                            <strong className="text-right font-serif text-lg text-[#183f37] sm:text-xl">
                                {total}
                            </strong>
                        </li>
                    );
                })}
            </ol>
            <p className="mt-2 text-xs text-[#587068]">
                Panjang batang dan angka menunjukkan jumlah tiket.
            </p>
        </div>
    );
}

function Dashboard({ categories, data, filters, onApplyFilters, onViewTickets }) {
    const emptyFilters = {
        date_from: "",
        date_to: "",
        category_id: "",
        status: "",
        priority: "",
        anonymity: "",
    };
    const [draftFilters, setDraftFilters] = useState(filters);

    useEffect(() => setDraftFilters(filters), [filters]);

    const metrics = [
        ["Total tiket", data.total_tickets],
        ["Tiket hari ini", data.today_tickets],
        ["Tiket anonim", data.anonymous_tickets],
        ["Respons Management", data.management_responses],
        ["Kategori aktif", data.active_categories],
    ];
    return (
        <section className="min-w-0">
            <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                COMMAND CENTER
            </p>
            <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                    <h1 className="font-serif text-[2rem] font-bold leading-tight sm:text-4xl">
                        Dashboard Management
                    </h1>
                    <p className="mt-2 text-sm leading-6 text-[#587068]">
                        Ringkasan aktivitas suara karyawan saat ini.
                    </p>
                </div>
                <button
                    className="min-h-11 w-full rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50] sm:w-auto"
                    onClick={onViewTickets}
                    type="button"
                >
                    Lihat semua tiket
                </button>
            </div>
            <form
                className="mt-6 grid gap-3 rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6] p-4 sm:grid-cols-2 lg:grid-cols-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    onApplyFilters(draftFilters);
                }}
            >
                <div className="grid grid-cols-2 gap-3 sm:col-span-2 lg:col-span-2">
                    <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">Dari tanggal
                        <input className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal" max={draftFilters.date_to || undefined} onChange={(event) => setDraftFilters({ ...draftFilters, date_from: event.target.value })} type="date" value={draftFilters.date_from} />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">Sampai tanggal
                        <input className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal" min={draftFilters.date_from || undefined} onChange={(event) => setDraftFilters({ ...draftFilters, date_to: event.target.value })} type="date" value={draftFilters.date_to} />
                    </label>
                </div>
                <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">Kategori
                    <select className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal" onChange={(event) => setDraftFilters({ ...draftFilters, category_id: event.target.value })} value={draftFilters.category_id}>
                        <option value="">Semua kategori</option>
                        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                    </select>
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">Status
                    <select className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal" onChange={(event) => setDraftFilters({ ...draftFilters, status: event.target.value })} value={draftFilters.status}>
                        <option value="">Semua status</option><option value="Baru">Baru</option><option value="Diproses">Diproses</option><option value="Menunggu karyawan">Menunggu karyawan</option><option value="Selesai">Selesai</option>
                    </select>
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">Prioritas
                    <select className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal" onChange={(event) => setDraftFilters({ ...draftFilters, priority: event.target.value })} value={draftFilters.priority}>
                        <option value="">Semua prioritas</option><option value="Rendah">Rendah</option><option value="Sedang">Sedang</option><option value="Tinggi">Tinggi</option>
                    </select>
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">Identitas pengirim
                    <select className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal" onChange={(event) => setDraftFilters({ ...draftFilters, anonymity: event.target.value })} value={draftFilters.anonymity}>
                        <option value="">Semua tiket</option><option value="anonymous">Anonim</option><option value="identified">Tidak anonim</option>
                    </select>
                </label>
                <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-4">
                    <button className="min-h-11 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50]" type="submit">Terapkan filter</button>
                    <button className="min-h-11 rounded-xl border border-[#aebfb6] px-4 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]" onClick={() => { setDraftFilters(emptyFilters); onApplyFilters(emptyFilters); }} type="button">Reset</button>
                </div>
            </form>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-7 sm:grid-cols-3 xl:grid-cols-5">
                {metrics.map(([label, value]) => (
                    <article
                        className="min-w-0 rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6] p-4"
                        key={label}
                    >
                        <p className="text-xs font-semibold text-[#587068]">
                            {label}
                        </p>
                        <p className="mt-2 font-serif text-3xl font-bold">
                            {value}
                        </p>
                    </article>
                ))}
            </div>
            <div className="mt-6 grid min-w-0 gap-5 sm:mt-7 xl:grid-cols-[1.2fr_0.8fr]">
                <section className="min-w-0 rounded-[1.5rem] border border-[#d4ddd6] bg-[#fbfaf6] p-4 sm:p-5">
                    <h2 className="font-serif text-xl font-bold sm:text-2xl">
                        Kategori paling sering dikeluhkan
                    </h2>
                    <p className="mt-1 text-sm text-[#587068]">
                        Diagram jumlah tiket berdasarkan kategori.
                    </p>
                    <ComplaintDiagram
                        categories={data.category_complaints ?? []}
                    />
                </section>
                <section className="min-w-0 rounded-[1.5rem] border border-[#d4ddd6] bg-[#fbfaf6] p-4 sm:p-5">
                    <h2 className="font-serif text-xl font-bold sm:text-2xl">
                        Tiket terbaru
                    </h2>
                    <div className="mt-4 grid gap-2">
                        {data.recent_tickets?.length ? (
                            data.recent_tickets.map((ticket) => (
                                <div
                                    className="border-b border-[#e0e7e1] py-3 last:border-0"
                                    key={ticket.id}
                                >
                                    <p className="text-xs font-bold text-[#b55234]">
                                        {ticket.ticket_number}
                                    </p>
                                    <p className="mt-1 font-semibold">
                                        {ticket.title}
                                    </p>
                                    <p className="mt-1 text-sm text-[#587068]">
                                        {ticket.category?.name} ·{" "}
                                        {new Date(
                                            ticket.submitted_at,
                                        ).toLocaleDateString("id-ID")}
                                    </p>
                                </div>
                            ))
                        ) : (
                            <p className="text-sm text-[#587068]">
                                Belum ada tiket.
                            </p>
                        )}
                    </div>
                </section>
            </div>
        </section>
    );
}

function ActivityLogs() {
    const [activityLogs, setActivityLogs] = useState([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        jsonRequest("/management/activity-logs")
            .then((data) => setActivityLogs(data.activity_logs ?? []))
            .catch((exception) => setError(exception.message))
            .finally(() => setLoading(false));
    }, []);

    const location = (item) => {
        if (item.location_status === "granted")
            return `${Number(item.latitude).toFixed(5)}, ${Number(item.longitude).toFixed(5)}${item.accuracy_meters ? ` (±${Math.round(item.accuracy_meters)} m)` : ""}`;
        if (item.location_status === "denied") return "Izin GPS ditolak";
        return "Lokasi tidak tersedia";
    };

    return (
        <section>
            <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                SUPER ADMIN
            </p>
            <h1 className="mt-2 font-serif text-4xl font-bold">
                Log aktivitas
            </h1>
            <p className="mt-2 text-sm leading-6 text-[#587068]">
                Riwayat login akun, perangkat, IP, dan lokasi GPS jika pengguna
                memberikan izin.
            </p>
            {error && <Notice>{error}</Notice>}
            {loading ? (
                <p className="mt-6 rounded-2xl border border-dashed border-[#b9c9bf] px-5 py-12 text-center text-sm text-[#587068]">
                    Memuat log aktivitas...
                </p>
            ) : (
                <section className="mt-6 rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6]">
                    <div className="sm:hidden">
                        {activityLogs.length ? (
                            activityLogs.map((item) => (
                                <article
                                    className="border-b border-[#e0e7e1] p-4 last:border-b-0"
                                    key={item.id}
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <p className="min-w-0 break-words font-semibold text-[#183f37]">
                                            {item.username}
                                        </p>
                                        <time className="shrink-0 text-right text-xs leading-4 text-[#587068]">
                                            {new Intl.DateTimeFormat("id-ID", {
                                                dateStyle: "medium",
                                                timeStyle: "short",
                                            }).format(
                                                new Date(item.created_at),
                                            )}
                                        </time>
                                    </div>
                                    <dl className="mt-4 grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm leading-5">
                                        <dt className="font-semibold text-[#49665d]">
                                            Perangkat
                                        </dt>
                                        <dd className="break-words text-[#183f37]">
                                            {item.device ||
                                                "Perangkat tidak tersedia"}
                                        </dd>
                                        <dt className="font-semibold text-[#49665d]">
                                            IP
                                        </dt>
                                        <dd className="break-all text-[#183f37]">
                                            {item.ip_address || "-"}
                                        </dd>
                                        <dt className="font-semibold text-[#49665d]">
                                            Lokasi
                                        </dt>
                                        <dd className="break-words text-[#183f37]">
                                            {location(item)}
                                        </dd>
                                    </dl>
                                </article>
                            ))
                        ) : (
                            <p className="px-5 py-10 text-center text-sm text-[#587068]">
                                Belum ada aktivitas login yang tercatat.
                            </p>
                        )}
                    </div>
                    <div className="hidden overflow-x-auto sm:block">
                        <table className="min-w-[60rem] w-full border-collapse text-left text-sm">
                            <thead className="border-b border-[#d4ddd6] bg-[#edf3ee] text-xs text-[#315b50]">
                                <tr>
                                    <th className="w-16 px-5 py-4 font-semibold">
                                        No.
                                    </th>
                                    <th className="px-5 py-4 font-semibold">
                                        Waktu
                                    </th>
                                    <th className="px-5 py-4 font-semibold">
                                        Akun
                                    </th>
                                    <th className="px-5 py-4 font-semibold">
                                        Perangkat
                                    </th>
                                    <th className="px-5 py-4 font-semibold">
                                        IP
                                    </th>
                                    <th className="px-5 py-4 font-semibold">
                                        Lokasi
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {activityLogs.length ? (
                                    activityLogs.map((item, index) => (
                                        <tr
                                            className="border-b border-[#e0e7e1] last:border-b-0"
                                            key={item.id}
                                        >
                                            <td className="px-5 py-4 font-semibold text-[#49665d]">
                                                {index + 1}
                                            </td>
                                            <td className="whitespace-nowrap px-5 py-4 text-[#49665d]">
                                                {new Intl.DateTimeFormat(
                                                    "id-ID",
                                                    {
                                                        dateStyle: "medium",
                                                        timeStyle: "short",
                                                    },
                                                ).format(
                                                    new Date(item.created_at),
                                                )}
                                            </td>
                                            <td className="px-5 py-4 font-semibold text-[#183f37]">
                                                {item.username}
                                            </td>
                                            <td className="px-5 py-4 text-[#49665d]">
                                                {item.device ||
                                                    "Perangkat tidak tersedia"}
                                            </td>
                                            <td className="px-5 py-4 text-[#49665d]">
                                                {item.ip_address || "-"}
                                            </td>
                                            <td className="px-5 py-4 text-[#49665d]">
                                                {location(item)}
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td
                                            className="px-5 py-10 text-center text-sm text-[#587068]"
                                            colSpan="6"
                                        >
                                            Belum ada aktivitas login yang
                                            tercatat.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
        </section>
    );
}

function SearchableSelect({ label, onChange, options, value }) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const selected =
        options.find((option) => option.value === value) ?? options[0];
    const filteredOptions = options.filter((option) =>
        option.label.toLowerCase().includes(query.toLowerCase()),
    );

    useEffect(() => {
        const closeWithEscape = (event) => {
            if (event.key === "Escape") setOpen(false);
        };
        window.addEventListener("keydown", closeWithEscape);
        return () => window.removeEventListener("keydown", closeWithEscape);
    }, []);

    return (
        <div className="relative min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-[#49665d]">
                {label}
            </span>
            <button
                aria-expanded={open}
                className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[#aebfb6] bg-white px-3 text-left text-sm font-normal"
                onClick={() => {
                    setOpen(!open);
                    setQuery("");
                }}
                type="button"
            >
                <span className="truncate">{selected?.label}</span>
                <span aria-hidden="true">⌄</span>
            </button>
            {open && (
                <div className="absolute z-20 mt-2 w-full rounded-xl border border-[#aebfb6] bg-white p-2 shadow-lg">
                    <input
                        aria-label={`Cari ${label}`}
                        autoFocus
                        className="min-h-10 w-full rounded-lg border border-[#d4ddd6] px-3 text-sm"
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder={`Cari ${label.toLowerCase()}`}
                        value={query}
                    />{" "}
                    <div className="mt-2 max-h-48 overflow-y-auto">
                        {filteredOptions.length ? (
                            filteredOptions.map((option) => (
                                <button
                                    className={`flex min-h-10 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-[#edf3ee] ${option.value === value ? "bg-[#edf3ee] font-semibold text-[#183f37]" : ""}`}
                                    key={option.value}
                                    onClick={() => {
                                        onChange(option.value);
                                        setOpen(false);
                                    }}
                                    type="button"
                                >
                                    {option.label}
                                </button>
                            ))
                        ) : (
                            <p className="px-3 py-3 text-sm text-[#587068]">
                                Pilihan tidak ditemukan.
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

function Tickets({
    categories,
    categoryFilter,
    dateFrom,
    dateTo,
    onApplyFilters,
    onOpen,
    pagination,
    responseFilter,
    search,
    suggestions,
}) {
    const categoryOptions = [
        { value: "all", label: "Semua kategori" },
        ...categories.map((category) => ({
            value: category.id,
            label: category.name,
        })),
    ];
    const responseOptions = [
        { value: "all", label: "Semua tiket" },
        { value: "unanswered", label: "Belum direspons Management" },
        { value: "answered", label: "Sudah direspons Management" },
    ];
    const [draftFilters, setDraftFilters] = useState({
        search,
        responseFilter,
        categoryFilter,
        dateFrom,
        dateTo,
    });

    useEffect(() => {
        setDraftFilters({
            search,
            responseFilter,
            categoryFilter,
            dateFrom,
            dateTo,
        });
    }, [search, responseFilter, categoryFilter, dateFrom, dateTo]);

    const submitFilters = (event) => {
        event.preventDefault();
        onApplyFilters(draftFilters);
    };

    return (
        <section>
            <div>
                <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                    SEMUA TIKET
                </p>
                <h1 className="mt-2 font-serif text-4xl font-bold">
                    Tiket karyawan
                </h1>
                <p className="mt-2 text-sm leading-6 text-[#587068]">
                    {pagination.total} tiket tersimpan. Identitas tiket anonim
                    tetap disembunyikan.
                </p>
            </div>
            <form
                className="mt-7 grid gap-3 rounded-[1.5rem] border border-[#d4ddd6] bg-[#fbfaf6] p-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6"
                onSubmit={submitFilters}
            >
                <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[#49665d]">
                    Cari tiket
                    <input
                        className="min-h-11 min-w-0 w-full rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                        onChange={(event) =>
                            setDraftFilters((current) => ({
                                ...current,
                                search: event.target.value,
                            }))
                        }
                        placeholder="Nomor, judul, kategori"
                        value={draftFilters.search}
                    />
                </label>
                <SearchableSelect
                    label="Kategori"
                    onChange={(category) =>
                        setDraftFilters((current) => ({
                            ...current,
                            categoryFilter: category,
                        }))
                    }
                    options={categoryOptions}
                    value={draftFilters.categoryFilter}
                />
                <SearchableSelect
                    label="Respons Management"
                    onChange={(response) =>
                        setDraftFilters((current) => ({
                            ...current,
                            responseFilter: response,
                        }))
                    }
                    options={responseOptions}
                    value={draftFilters.responseFilter}
                />
                <div className="ticket-date-range col-span-full grid w-full min-w-0 grid-cols-1 gap-3 min-[340px]:grid-cols-2 sm:col-span-2 lg:col-span-2 2xl:col-span-2">
                    <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[#49665d]">
                        Dari tanggal
                        <input
                            className="min-h-11 min-w-0 w-full rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                            max={draftFilters.dateTo || undefined}
                            onChange={(event) =>
                                setDraftFilters((current) => ({
                                    ...current,
                                    dateFrom: event.target.value,
                                    dateTo:
                                        current.dateTo &&
                                        event.target.value > current.dateTo
                                            ? ""
                                            : current.dateTo,
                                }))
                            }
                            type="date"
                            value={draftFilters.dateFrom}
                        />
                    </label>
                    <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[#49665d]">
                        Sampai tanggal
                        <input
                            className="min-h-11 min-w-0 w-full rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                            min={draftFilters.dateFrom || undefined}
                            onChange={(event) =>
                                setDraftFilters((current) => ({
                                    ...current,
                                    dateTo: event.target.value,
                                }))
                            }
                            type="date"
                            value={draftFilters.dateTo}
                        />
                    </label>
                </div>
                <div className="grid gap-1.5 sm:col-span-2 lg:col-span-3 2xl:col-span-1">
                    <button
                        className="min-h-11 w-full rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6b1742]"
                        type="submit"
                    >
                        Cari tiket
                    </button>
                </div>
            </form>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#587068]" aria-label="Keterangan warna tiket">
                <span className="font-semibold text-[#315b50]">Keterangan warna</span>
                <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 rounded-full border border-[#aebfb6] bg-white" />Sudah direspons</span>
                <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 rounded-full border border-[#e2be47] bg-[#fff4c2]" />Belum direspons</span>
            </div>
            <div className="mt-3 grid gap-3">
                {suggestions.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[#b9c9bf] px-5 py-10 text-center text-sm text-[#587068]">
                        Tidak ada tiket yang sesuai dengan filter.
                    </p>
                ) : (
                    suggestions.map((item) => (
                        <article
                            className={`flex flex-col gap-4 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${item.management_responses_count === 0 ? "border-[#e2be47] bg-[#fff4c2]" : "border-[#d4ddd6] bg-white"}`}
                            key={item.id}
                        >
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-xs font-bold tracking-wide text-[#b55234]">
                                        {item.ticket_number}
                                    </p>
                                    <span className="inline-flex items-center rounded-full bg-[#edf3ee] px-2.5 py-1 text-xs font-semibold text-[#315b50]">
                                        {item.is_anonymous
                                            ? "Anonim"
                                            : `${item.submitted_by?.first_name ?? "Karyawan"} ${item.submitted_by?.last_name ?? ""}`}
                                    </span>
                                </div>
                                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                                    <h2 className="min-w-0 font-serif text-xl font-bold">
                                        {item.title}
                                    </h2>
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-[#d4ddd6] text-sm text-[#587068] sm:border-l sm:pl-4">
                                        <span className="rounded-full bg-[#edf3ee] px-2.5 py-1 text-xs font-semibold text-[#315b50]">
                                            {item.category?.name}
                                        </span>
                                        <span>
                                            {new Date(
                                                item.submitted_at,
                                            ).toLocaleDateString("id-ID")}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <button
                                className="min-h-11 self-end rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50] sm:self-auto"
                                onClick={() => onOpen(item.id)}
                                type="button"
                            >
                                Buka tiket
                            </button>
                        </article>
                    ))
                )}
            </div>
            {pagination.last_page > 1 && (
                <nav
                    aria-label="Halaman tiket"
                    className="mt-6 flex flex-wrap items-center justify-between gap-3"
                >
                    <p className="text-sm text-[#587068]">
                        Halaman {pagination.current_page} dari{" "}
                        {pagination.last_page}
                    </p>
                    <div className="flex gap-2">
                        <button
                            className="min-h-11 rounded-xl border border-[#aebfb6] px-4 text-sm font-semibold disabled:opacity-50"
                            disabled={pagination.current_page === 1}
                            onClick={() => onOpen("page:previous")}
                            type="button"
                        >
                            Sebelumnya
                        </button>
                        <button
                            className="min-h-11 rounded-xl border border-[#aebfb6] px-4 text-sm font-semibold disabled:opacity-50"
                            disabled={
                                pagination.current_page === pagination.last_page
                            }
                            onClick={() => onOpen("page:next")}
                            type="button"
                        >
                            Berikutnya
                        </button>
                    </div>
                </nav>
            )}
        </section>
    );
}

function Categories({
    categories,
    onCreate,
    onDelete = (category) =>
        jsonRequest(`/management/categories/${category.id}`, {
            method: "DELETE",
        }),
    onUpdate,
}) {
    const [form, setForm] = useState({ name: "", description: "" });
    const [search, setSearch] = useState("");
    const [editingCategory, setEditingCategory] = useState(null);
    const [editForm, setEditForm] = useState({
        name: "",
        description: "",
        is_active: true,
    });
    const [deletedIds, setDeletedIds] = useState([]);
    const [categoryChanges, setCategoryChanges] = useState({});
    const [page, setPage] = useState(1);
    const [sort, setSort] = useState({ key: "name", direction: "asc" });
    const rowsPerPage = 5;
    const normalizedSearch = search.trim().toLocaleLowerCase("id-ID");
    const displayedCategories = categories.map((category) => ({
        ...category,
        ...categoryChanges[category.id],
    }));
    const filteredCategories = displayedCategories.filter(
        (category) =>
            !deletedIds.includes(category.id) &&
            `${category.name} ${category.description ?? ""}`
                .toLocaleLowerCase("id-ID")
                .includes(normalizedSearch),
    );
    const sortedCategories = [...filteredCategories].sort((left, right) => {
        const leftValue =
            sort.key === "status"
                ? Number(left.is_active)
                : (left[sort.key] ?? "").toLocaleLowerCase("id-ID");
        const rightValue =
            sort.key === "status"
                ? Number(right.is_active)
                : (right[sort.key] ?? "").toLocaleLowerCase("id-ID");
        if (leftValue === rightValue) return 0;
        const result = leftValue > rightValue ? 1 : -1;
        return sort.direction === "asc" ? result : -result;
    });
    const pageCount = Math.max(
        1,
        Math.ceil(sortedCategories.length / rowsPerPage),
    );
    const currentPage = Math.min(page, pageCount);
    const visibleCategories = sortedCategories.slice(
        (currentPage - 1) * rowsPerPage,
        currentPage * rowsPerPage,
    );
    const updateSort = (key) =>
        setSort((current) => ({
            key,
            direction:
                current.key === key && current.direction === "asc"
                    ? "desc"
                    : "asc",
        }));
    const sortLabel = (key, label) =>
        `${label}${sort.key === key ? (sort.direction === "asc" ? " (naik)" : " (turun)") : ""}`;

    useEffect(() => {
        setPage(1);
    }, [search]);

    const startEditing = (category) => {
        setEditingCategory(category);
        setEditForm({
            name: category.name,
            description: category.description ?? "",
            is_active: category.is_active,
        });
    };
    const saveEdit = async (event) => {
        event.preventDefault();
        try {
            await jsonRequest(`/management/categories/${editingCategory.id}`, {
                method: "PATCH",
                body: JSON.stringify(editForm),
            });
            setCategoryChanges((current) => ({
                ...current,
                [editingCategory.id]: editForm,
            }));
            setEditingCategory(null);
        } catch (requestError) {
            window.alert(
                requestError.message || "Kategori tidak dapat diperbarui.",
            );
        }
    };
    const deleteCategory = async (category) => {
        if (
            !window.confirm(
                `Hapus kategori "${category.name}"? Kategori yang sudah dipakai tiket tidak dapat dihapus.`,
            )
        )
            return;
        try {
            await onDelete(category);
            setDeletedIds((current) => [...current, category.id]);
        } catch (requestError) {
            window.alert(
                requestError.message || "Kategori tidak dapat dihapus.",
            );
        }
    };

    useEffect(() => {
        if (!editingCategory) return undefined;
        const onKeyDown = (event) => {
            if (event.key === "Escape") setEditingCategory(null);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [editingCategory]);

    return (
        <section>
            <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                PENGELOLAAN
            </p>
            <h1 className="mt-2 font-serif text-4xl font-bold">
                Kategori suara
            </h1>
            <p className="mt-2 text-sm leading-6 text-[#587068]">
                Kategori aktif tersedia di formulir suara karyawan.
            </p>
            <form
                className="mt-7 grid gap-3 rounded-[1.5rem] border border-[#d4ddd6] bg-[#fbfaf6] p-5 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end"
                onSubmit={(event) => {
                    event.preventDefault();
                    onCreate(form);
                    setForm({ name: "", description: "" });
                }}
            >
                <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                    Nama kategori
                    <input
                        className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                        onChange={(event) =>
                            setForm({ ...form, name: event.target.value })
                        }
                        required
                        value={form.name}
                    />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                    Deskripsi
                    <input
                        className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                        onChange={(event) =>
                            setForm({
                                ...form,
                                description: event.target.value,
                            })
                        }
                        value={form.description}
                    />
                </label>
                <button
                    className="min-h-11 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50]"
                    type="submit"
                >
                    Tambah kategori
                </button>
            </form>
            <section
                aria-label="Tabel kategori suara"
                className="mt-5 rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6]"
            >
                <div className="flex flex-col gap-3 border-b border-[#d4ddd6] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-[#587068]">
                        Menampilkan{" "}
                        {sortedCategories.length
                            ? (currentPage - 1) * rowsPerPage + 1
                            : 0}
                        -
                        {Math.min(
                            currentPage * rowsPerPage,
                            sortedCategories.length,
                        )}{" "}
                        dari {sortedCategories.length} kategori
                    </p>
                    <label className="relative block">
                        <span className="sr-only">Cari kategori</span>
                        <input
                            className="min-h-11 w-full rounded-xl border border-[#aebfb6] bg-white py-2 pl-3 pr-10 text-sm text-[#183f37] placeholder:text-[#6c8179] sm:w-72"
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Cari nama atau deskripsi..."
                            type="search"
                            value={search}
                        />
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#315b50]"
                        >
                            ⌕
                        </span>
                    </label>
                </div>
                <div className="sm:hidden">
                    {visibleCategories.length ? (
                        visibleCategories.map((category) => (
                            <article
                                className="border-b border-[#e0e7e1] p-4 last:border-b-0"
                                key={category.id}
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h2 className="font-serif text-lg font-bold text-[#183f37]">
                                            {category.name}
                                        </h2>
                                        <p className="mt-1 text-sm leading-5 text-[#49665d]">
                                            {category.description ||
                                                "Tanpa deskripsi"}
                                        </p>
                                    </div>
                                    <span
                                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${category.is_active ? "bg-[#edf3ee] text-[#315b50]" : "bg-[#f5eff9] text-[#6b1742]"}`}
                                    >
                                        {category.is_active
                                            ? "Aktif"
                                            : "Nonaktif"}
                                    </span>
                                </div>
                                <div className="mt-4 grid grid-cols-2 gap-2">
                                    <button
                                        className="min-h-11 rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6b1742]"
                                        onClick={() => startEditing(category)}
                                        type="button"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        className="min-h-11 rounded-xl border border-[#e8c4b3] px-3 text-sm font-semibold text-[#9b482c] hover:bg-[#fff4ee] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6b1742]"
                                        onClick={() => deleteCategory(category)}
                                        type="button"
                                    >
                                        Hapus
                                    </button>
                                </div>
                            </article>
                        ))
                    ) : (
                        <p className="px-5 py-10 text-center text-sm text-[#587068]">
                            {search
                                ? "Kategori yang dicari tidak ditemukan."
                                : "Belum ada kategori."}
                        </p>
                    )}
                </div>
                <div className="hidden overflow-x-auto sm:block">
                    <table className="min-w-[44rem] w-full border-collapse text-left text-sm">
                        <thead className="border-b border-[#d4ddd6] bg-[#edf3ee] text-xs text-[#315b50]">
                            <tr>
                                <th className="w-16 px-5 py-4 font-semibold">
                                    No.
                                </th>
                                <th
                                    aria-sort={
                                        sort.key === "name"
                                            ? sort.direction === "asc"
                                                ? "ascending"
                                                : "descending"
                                            : "none"
                                    }
                                    className="px-5 py-4 font-semibold"
                                >
                                    <button
                                        className="inline-flex min-h-8 items-center gap-1 text-left hover:text-[#183f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6b1742]"
                                        onClick={() => updateSort("name")}
                                        type="button"
                                    >
                                        {sortLabel("name", "Nama kategori")}
                                    </button>
                                </th>
                                <th
                                    aria-sort={
                                        sort.key === "description"
                                            ? sort.direction === "asc"
                                                ? "ascending"
                                                : "descending"
                                            : "none"
                                    }
                                    className="px-5 py-4 font-semibold"
                                >
                                    <button
                                        className="inline-flex min-h-8 items-center gap-1 text-left hover:text-[#183f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6b1742]"
                                        onClick={() =>
                                            updateSort("description")
                                        }
                                        type="button"
                                    >
                                        {sortLabel("description", "Deskripsi")}
                                    </button>
                                </th>
                                <th
                                    aria-sort={
                                        sort.key === "status"
                                            ? sort.direction === "asc"
                                                ? "ascending"
                                                : "descending"
                                            : "none"
                                    }
                                    className="px-5 py-4 font-semibold"
                                >
                                    <button
                                        className="inline-flex min-h-8 items-center gap-1 text-left hover:text-[#183f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6b1742]"
                                        onClick={() => updateSort("status")}
                                        type="button"
                                    >
                                        {sortLabel("status", "Status")}
                                    </button>
                                </th>
                                <th className="px-5 py-4 text-left font-semibold">
                                    Aksi
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {visibleCategories.length ? (
                                visibleCategories.map((category, index) => (
                                    <tr
                                        className="border-b border-[#e0e7e1] last:border-b-0"
                                        key={category.id}
                                    >
                                        <td className="px-5 py-4 font-semibold text-[#49665d]">
                                            {(currentPage - 1) * rowsPerPage + index + 1}
                                        </td>
                                        <td className="px-5 py-4 font-semibold text-[#183f37]">
                                            {category.name}
                                        </td>
                                        <td className="max-w-xl px-5 py-4 text-[#49665d]">
                                            {category.description ||
                                                "Tanpa deskripsi"}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${category.is_active ? "bg-[#edf3ee] text-[#315b50]" : "bg-[#f5eff9] text-[#6b1742]"}`}
                                            >
                                                {category.is_active
                                                    ? "Aktif"
                                                    : "Nonaktif"}
                                            </span>
                                        </td>
                                        <td className="px-5 py-4">
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6b1742]"
                                                    onClick={() =>
                                                        startEditing(category)
                                                    }
                                                    type="button"
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    className="min-h-10 rounded-xl border border-[#e8c4b3] px-3 text-sm font-semibold text-[#9b482c] hover:bg-[#fff4ee] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6b1742]"
                                                    onClick={() =>
                                                        deleteCategory(category)
                                                    }
                                                    type="button"
                                                >
                                                    Hapus
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        className="px-5 py-10 text-center text-sm text-[#587068]"
                                        colSpan="5"
                                    >
                                        {search
                                            ? "Kategori yang dicari tidak ditemukan."
                                            : "Belum ada kategori."}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                {pageCount > 1 && (
                    <nav
                        aria-label="Halaman kategori"
                        className="flex flex-wrap items-center justify-between gap-3 border-t border-[#d4ddd6] p-4"
                    >
                        <p className="text-sm text-[#587068]">
                            Halaman {currentPage} dari {pageCount}
                        </p>
                        <div className="flex gap-2">
                            <button
                                className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] disabled:cursor-not-allowed disabled:opacity-50"
                                disabled={currentPage === 1}
                                onClick={() =>
                                    setPage((current) => current - 1)
                                }
                                type="button"
                            >
                                Sebelumnya
                            </button>
                            <button
                                className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] disabled:cursor-not-allowed disabled:opacity-50"
                                disabled={currentPage === pageCount}
                                onClick={() =>
                                    setPage((current) => current + 1)
                                }
                                type="button"
                            >
                                Berikutnya
                            </button>
                        </div>
                    </nav>
                )}
            </section>
            {editingCategory && (
                <div
                    aria-label={`Edit kategori ${editingCategory.name}`}
                    aria-modal="true"
                    className="fixed inset-0 z-50 grid place-items-center bg-[#183f37]/55 p-4"
                    role="dialog"
                >
                    <section className="w-full max-w-lg rounded-2xl bg-[#fbfaf6] p-5 shadow-2xl sm:p-7">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="text-sm font-semibold tracking-[0.12em] text-[#b55234]">
                                    PENGELOLAAN KATEGORI
                                </p>
                                <h2 className="mt-2 font-serif text-3xl font-bold">
                                    Edit kategori
                                </h2>
                            </div>
                            <button
                                aria-label="Tutup modal edit kategori"
                                className="min-h-11 min-w-11 rounded-xl border border-[#aebfb6] text-lg font-semibold text-[#315b50] hover:bg-[#edf3ee]"
                                onClick={() => setEditingCategory(null)}
                                type="button"
                            >
                                ×
                            </button>
                        </div>
                        <form className="mt-6 grid gap-4" onSubmit={saveEdit}>
                            <label className="grid gap-1.5 text-sm font-semibold text-[#49665d]">
                                Nama kategori
                                <input
                                    className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 font-normal text-[#183f37]"
                                    onChange={(event) =>
                                        setEditForm({
                                            ...editForm,
                                            name: event.target.value,
                                        })
                                    }
                                    required
                                    value={editForm.name}
                                />
                            </label>
                            <label className="grid gap-1.5 text-sm font-semibold text-[#49665d]">
                                Deskripsi
                                <textarea
                                    className="min-h-24 rounded-xl border border-[#aebfb6] bg-white px-3 py-2 font-normal text-[#183f37]"
                                    onChange={(event) =>
                                        setEditForm({
                                            ...editForm,
                                            description: event.target.value,
                                        })
                                    }
                                    value={editForm.description}
                                />
                            </label>
                            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[#d4ddd6] bg-white px-3 text-sm font-semibold text-[#49665d]">
                                <input
                                    checked={editForm.is_active}
                                    onChange={(event) =>
                                        setEditForm({
                                            ...editForm,
                                            is_active: event.target.checked,
                                        })
                                    }
                                    type="checkbox"
                                />
                                Kategori aktif
                            </label>
                            <div className="mt-3 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                                <button
                                    className="min-h-11 rounded-xl border border-[#aebfb6] px-4 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]"
                                    onClick={() => setEditingCategory(null)}
                                    type="button"
                                >
                                    Batal
                                </button>
                                <button
                                    className="min-h-11 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50]"
                                    type="submit"
                                >
                                    Simpan perubahan
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </section>
    );
}

function Departments({ departments, onCreate, onUpdate }) {
    const [form, setForm] = useState({ name: "", code: "" });
    const [editingDepartment, setEditingDepartment] = useState(null);
    const [editForm, setEditForm] = useState({
        name: "",
        code: "",
        is_active: true,
    });

    const startEditing = (department) => {
        setEditingDepartment(department);
        setEditForm({
            name: department.name,
            code: department.code,
            is_active: department.is_active,
        });
    };

    useEffect(() => {
        if (!editingDepartment) return undefined;
        const closeWithEscape = (event) => {
            if (event.key === "Escape") setEditingDepartment(null);
        };
        window.addEventListener("keydown", closeWithEscape);
        return () => window.removeEventListener("keydown", closeWithEscape);
    }, [editingDepartment]);

    return (
        <section>
            <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                MASTER DATA
            </p>
            <h1 className="mt-2 font-serif text-4xl font-bold">Divisi</h1>
            <p className="mt-2 text-sm leading-6 text-[#587068]">
                Kelola divisi yang digunakan untuk mengelompokkan data karyawan
                dan masukan.
            </p>
            <form
                className="mt-7 grid gap-3 rounded-[1.5rem] border border-[#d4ddd6] bg-[#fbfaf6] p-5 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
                onSubmit={(event) => {
                    event.preventDefault();
                    onCreate(form);
                    setForm({ name: "", code: "" });
                }}
            >
                <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                    Nama divisi
                    <input
                        className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                        onChange={(event) =>
                            setForm({ ...form, name: event.target.value })
                        }
                        required
                        value={form.name}
                    />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                    Kode divisi
                    <input
                        className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal uppercase"
                        maxLength="20"
                        onChange={(event) =>
                            setForm({
                                ...form,
                                code: event.target.value.toUpperCase(),
                            })
                        }
                        required
                        value={form.code}
                    />
                </label>
                <button
                    className="min-h-11 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6b1742]"
                    type="submit"
                >
                    Tambah divisi
                </button>
            </form>
            <section
                aria-label="Daftar divisi"
                className="mt-5 overflow-hidden rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6]"
            >
                {departments.length ? (
                    <>
                        <div className="sm:hidden">
                            {departments.map((department, index) => (
                                <article className="border-b border-[#e0e7e1] p-4 last:border-b-0" key={department.id}>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold tracking-wide text-[#b55234]">No. {index + 1}</p>
                                            <h2 className="mt-1 font-serif text-lg font-bold text-[#183f37]">{department.name}</h2>
                                            <p className="mt-1 text-sm text-[#49665d]">Kode: {department.code}</p>
                                        </div>
                                        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${department.is_active ? "bg-[#edf3ee] text-[#315b50]" : "bg-[#f5eff9] text-[#6b1742]"}`}>{department.is_active ? "Aktif" : "Nonaktif"}</span>
                                    </div>
                                    <button className="mt-4 min-h-11 w-full rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]" onClick={() => startEditing(department)} type="button">Edit</button>
                                </article>
                            ))}
                        </div>
                        <div className="hidden overflow-x-auto sm:block">
                            <table className="min-w-[44rem] w-full border-collapse text-left text-sm">
                                <thead className="border-b border-[#d4ddd6] bg-[#edf3ee] text-xs text-[#315b50]">
                                    <tr>
                                        <th className="w-16 px-5 py-4 font-semibold">No.</th>
                                        <th className="px-5 py-4 font-semibold">Nama divisi</th>
                                        <th className="px-5 py-4 font-semibold">Kode divisi</th>
                                        <th className="px-5 py-4 font-semibold">Status</th>
                                        <th className="px-5 py-4 text-left font-semibold">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {departments.map((department, index) => (
                                        <tr className="border-b border-[#e0e7e1] last:border-b-0" key={department.id}>
                                            <td className="px-5 py-4 font-semibold text-[#49665d]">{index + 1}</td>
                                            <td className="px-5 py-4 font-semibold text-[#183f37]">{department.name}</td>
                                            <td className="px-5 py-4 text-[#49665d]">{department.code}</td>
                                            <td className="px-5 py-4"><span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${department.is_active ? "bg-[#edf3ee] text-[#315b50]" : "bg-[#f5eff9] text-[#6b1742]"}`}>{department.is_active ? "Aktif" : "Nonaktif"}</span></td>
                                            <td className="px-5 py-4"><button className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]" onClick={() => startEditing(department)} type="button">Edit</button></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </>
                ) : (
                    <p className="px-5 py-10 text-center text-sm text-[#587068]">
                        Belum ada divisi. Tambahkan divisi pertama melalui form di atas.
                    </p>
                )}
            </section>
            {editingDepartment && (
                <div
                    aria-label={`Edit divisi ${editingDepartment.name}`}
                    aria-modal="true"
                    className="fixed inset-0 z-50 grid place-items-center bg-[#183f37]/55 p-4"
                    role="dialog"
                >
                    <section className="w-full max-w-lg rounded-2xl bg-[#fbfaf6] p-5 shadow-2xl sm:p-7">
                        <h2 className="font-serif text-3xl font-bold">Edit divisi</h2>
                        <form
                            className="mt-6 grid gap-4"
                            onSubmit={(event) => {
                                event.preventDefault();
                                onUpdate(editingDepartment, editForm);
                                setEditingDepartment(null);
                            }}
                        >
                            <label className="grid gap-1.5 text-sm font-semibold text-[#49665d]">
                                Nama divisi
                                <input
                                    className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 font-normal"
                                    onChange={(event) => setEditForm({ ...editForm, name: event.target.value })}
                                    required
                                    value={editForm.name}
                                />
                            </label>
                            <label className="grid gap-1.5 text-sm font-semibold text-[#49665d]">
                                Kode divisi
                                <input
                                    className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 font-normal uppercase"
                                    maxLength="20"
                                    onChange={(event) => setEditForm({ ...editForm, code: event.target.value.toUpperCase() })}
                                    required
                                    value={editForm.code}
                                />
                            </label>
                            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[#d4ddd6] bg-white px-3 text-sm font-semibold text-[#49665d]">
                                <input
                                    checked={editForm.is_active}
                                    onChange={(event) => setEditForm({ ...editForm, is_active: event.target.checked })}
                                    type="checkbox"
                                />
                                Divisi aktif
                            </label>
                            <div className="mt-3 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                                <button
                                    className="min-h-11 rounded-xl border border-[#aebfb6] px-4 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]"
                                    onClick={() => setEditingDepartment(null)}
                                    type="button"
                                >
                                    Batal
                                </button>
                                <button
                                    className="min-h-11 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50]"
                                    type="submit"
                                >
                                    Simpan perubahan
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </section>
    );
}

function Accounts({ categories, onCreate, onUpdate, roles, users }) {
    const [form, setForm] = useState(initialAccount);
    const [showCreatePassword, setShowCreatePassword] = useState({
        password: false,
        confirmation: false,
    });
    const [drafts, setDrafts] = useState({});
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [sort, setSort] = useState({ key: "name", direction: "asc" });
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [editingAccount, setEditingAccount] = useState(null);
    const managementRoleOptions = roles
        .filter(
            (role) =>
                !["employee", "management", "super_admin"].includes(role.name),
        )
        .map((role) => ({ value: role.id, label: role.name }));
    const access = {
        employee: "Tiket milik sendiri",
        management: "Dashboard dan semua tiket",
        super_admin: "Seluruh akses dan akun",
    };
    const draftFor = (account) =>
        drafts[account.id] ?? {
            role: account.role,
            accesses: account.roles
                ?.map((role) => role.name)
                .filter((name) =>
                    ["employee", "management"].includes(name),
                ) ?? [account.role],
            role_id:
                (account.roles ?? []).find(
                    (role) =>
                        !["employee", "management", "super_admin"].includes(
                            role.name,
                        ),
                )?.id ?? "",
            is_active: account.is_active,
            category_ids: (account.handled_categories ?? []).map(
                (category) => category.id,
            ),
        };
    const updateDraft = (account, changes) =>
        setDrafts((current) => ({
            ...current,
            [account.id]: { ...draftFor(account), ...changes },
        }));
    const saveAccess = (account) => {
        const draft = draftFor(account);
        onUpdate(account, {
            accesses: draft.accesses,
            role_id: draft.accesses.includes("management")
                ? draft.role_id || null
                : null,
            is_active: draft.is_active,
            category_ids: draft.accesses.includes("management")
                ? draft.category_ids
                : [],
        });
    };
    const toggleCategory = (categoryId, categoryIds) =>
        categoryIds.includes(categoryId)
            ? categoryIds.filter((id) => id !== categoryId)
            : [...categoryIds, categoryId];
    const filteredUsers = users.filter((account) =>
        [account.first_name, account.last_name, account.username, account.email]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase("id-ID")
            .includes(search.trim().toLocaleLowerCase("id-ID")),
    );
    const sortedUsers = [...filteredUsers].sort((left, right) => {
        const value = (account) =>
            sort.key === "name"
                ? `${account.first_name} ${account.last_name}`
                : (account[sort.key] ?? "");
        const result = String(value(left)).localeCompare(
            String(value(right)),
            "id-ID",
        );
        return sort.direction === "asc" ? result : -result;
    });
    const rowsPerPage = 5;
    const pageCount = Math.max(1, Math.ceil(sortedUsers.length / rowsPerPage));
    const currentPage = Math.min(page, pageCount);
    const visibleUsers = sortedUsers.slice(
        (currentPage - 1) * rowsPerPage,
        currentPage * rowsPerPage,
    );
    const updateSort = (key) =>
        setSort((current) => ({
            key,
            direction:
                current.key === key && current.direction === "asc"
                    ? "desc"
                    : "asc",
        }));
    const accountTypeLabel = (role) =>
        ({
            employee: "Karyawan",
            management: "Management",
            super_admin: "Super Admin",
        })[role] ?? role;
    const accountAccesses = (account) => {
        if (account.role === "super_admin") return ["super_admin"];
        const roles =
            account.roles
                ?.map((role) => role.name)
                .filter((role) => ["employee", "management"].includes(role)) ??
            [];
        return roles.length ? roles : [account.role];
    };
    const createdAt = (date) =>
        date
            ? new Intl.DateTimeFormat("id-ID", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
              }).format(new Date(date))
            : "-";

    useEffect(() => {
        setPage(1);
    }, [search]);

    useEffect(() => {
        if (!editingAccount) return undefined;
        const onKeyDown = (event) => {
            if (event.key === "Escape") setEditingAccount(null);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [editingAccount]);

    return (
        <section>
            <div className="flex flex-col gap-4 border-b border-[#d4ddd6] pb-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                    <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                        SUPER ADMIN
                    </p>
                    <h1 className="mt-2 font-serif text-4xl font-bold">
                        Daftar Users
                    </h1>
                </div>
                <div className="flex">
                    <button
                        className="min-h-11 rounded-xl bg-[#6b1742] px-4 text-sm font-bold text-white hover:bg-[#841f55]"
                        onClick={() => setShowCreateForm((visible) => !visible)}
                        type="button"
                    >
                        {showCreateForm ? "Tutup form" : "+ Tambah akun"}
                    </button>
                </div>
            </div>
            {showCreateForm && (
                <form
                    className="mt-5 grid gap-4 rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6] p-5 sm:grid-cols-2"
                    onSubmit={(event) => {
                        event.preventDefault();
                        onCreate(form);
                        setForm(initialAccount);
                        setShowCreateForm(false);
                    }}
                >
                    <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                        Nama depan
                        <input
                            className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    first_name: event.target.value,
                                })
                            }
                            required
                            value={form.first_name}
                        />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                        Nama belakang
                        <input
                            className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    last_name: event.target.value,
                                })
                            }
                            required
                            value={form.last_name}
                        />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                        Username
                        <input
                            className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    username: event.target.value,
                                })
                            }
                            required
                            value={form.username}
                        />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                        Email
                        <input
                            className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                            onChange={(event) =>
                                setForm({ ...form, email: event.target.value })
                            }
                            required
                            type="email"
                            value={form.email}
                        />
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                        Password
                        <span className="flex min-h-11 overflow-hidden rounded-xl border border-[#aebfb6] bg-white focus-within:border-[#315b50] focus-within:ring-2 focus-within:ring-[#315b50]/20">
                            <input
                                className="min-w-0 flex-1 bg-transparent px-3 text-sm font-normal outline-none"
                                minLength="12"
                                onChange={(event) =>
                                    setForm({
                                        ...form,
                                        password: event.target.value,
                                    })
                                }
                                required
                                type={
                                    showCreatePassword.password
                                        ? "text"
                                        : "password"
                                }
                                value={form.password}
                            />
                            <button
                                aria-label={
                                    showCreatePassword.password
                                        ? "Sembunyikan password"
                                        : "Tampilkan password"
                                }
                                className="border-l border-[#aebfb6] px-4 text-xs font-bold text-[#315b50] hover:bg-[#edf3ee]"
                                onClick={() =>
                                    setShowCreatePassword((current) => ({
                                        ...current,
                                        password: !current.password,
                                    }))
                                }
                                type="button"
                            >
                                {showCreatePassword.password
                                    ? "Tutup"
                                    : "Lihat"}
                            </button>
                        </span>
                    </label>
                    <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                        Konfirmasi password
                        <span className="flex min-h-11 overflow-hidden rounded-xl border border-[#aebfb6] bg-white focus-within:border-[#315b50] focus-within:ring-2 focus-within:ring-[#315b50]/20">
                            <input
                                className="min-w-0 flex-1 bg-transparent px-3 text-sm font-normal outline-none"
                                minLength="12"
                                onChange={(event) =>
                                    setForm({
                                        ...form,
                                        password_confirmation:
                                            event.target.value,
                                    })
                                }
                                required
                                type={
                                    showCreatePassword.confirmation
                                        ? "text"
                                        : "password"
                                }
                                value={form.password_confirmation}
                            />
                            <button
                                aria-label={
                                    showCreatePassword.confirmation
                                        ? "Sembunyikan konfirmasi password"
                                        : "Tampilkan konfirmasi password"
                                }
                                className="border-l border-[#aebfb6] px-4 text-xs font-bold text-[#315b50] hover:bg-[#edf3ee]"
                                onClick={() =>
                                    setShowCreatePassword((current) => ({
                                        ...current,
                                        confirmation: !current.confirmation,
                                    }))
                                }
                                type="button"
                            >
                                {showCreatePassword.confirmation
                                    ? "Tutup"
                                    : "Lihat"}
                            </button>
                        </span>
                    </label>
                    <fieldset className="grid gap-2 sm:col-span-2">
                        <legend className="text-xs font-semibold text-[#49665d]">
                            Status akses
                        </legend>
                        <p className="text-xs leading-5 text-[#587068]">
                            Pilih satu atau kedua akses sesuai kebutuhan akun.
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {[
                                ["employee", "Employee"],
                                ["management", "Management"],
                            ].map(([value, label]) => (
                                <label
                                    className="flex min-h-11 items-center gap-3 rounded-xl border border-[#d4ddd6] bg-white px-3 text-sm text-[#315b50]"
                                    key={value}
                                >
                                    <input
                                        checked={form.accesses.includes(value)}
                                        onChange={() =>
                                            setForm({
                                                ...form,
                                                accesses:
                                                    form.accesses.includes(
                                                        value,
                                                    )
                                                        ? form.accesses.filter(
                                                              (access) =>
                                                                  access !==
                                                                  value,
                                                          )
                                                        : [
                                                              ...form.accesses,
                                                              value,
                                                          ],
                                            })
                                        }
                                        required={
                                            form.accesses.length === 1 &&
                                            form.accesses.includes(value)
                                        }
                                        type="checkbox"
                                    />
                                    {label}
                                </label>
                            ))}
                        </div>
                    </fieldset>
                    {form.accesses.includes("management") && (
                        <>
                            <label className="grid gap-1.5 text-xs font-semibold text-[#49665d] sm:col-span-2">
                                Role jabatan
                                <Select
                                    classNamePrefix="role-select"
                                    isClearable
                                    isSearchable
                                    onChange={(option) =>
                                        setForm({
                                            ...form,
                                            role_id: option?.value ?? "",
                                        })
                                    }
                                    options={managementRoleOptions}
                                    placeholder="Pilih atau cari role jabatan..."
                                    value={
                                        managementRoleOptions.find(
                                            (option) =>
                                                option.value === form.role_id,
                                        ) ?? null
                                    }
                                />
                            </label>
                            <fieldset className="grid gap-2 sm:col-span-2">
                                <legend className="text-xs font-semibold text-[#49665d]">
                                    Kategori penugasan
                                </legend>
                                <p className="text-xs leading-5 text-[#587068]">
                                    Pilih kategori tiket yang dapat ditangani
                                    akun Management ini.
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {categories.map((category) => (
                                        <label
                                            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#d4ddd6] bg-white px-3 text-sm text-[#315b50]"
                                            key={category.id}
                                        >
                                            <input
                                                checked={form.category_ids.includes(
                                                    category.id,
                                                )}
                                                onChange={() =>
                                                    setForm({
                                                        ...form,
                                                        category_ids:
                                                            toggleCategory(
                                                                category.id,
                                                                form.category_ids,
                                                            ),
                                                    })
                                                }
                                                type="checkbox"
                                            />
                                            {category.name}
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                        </>
                    )}
                    <button
                        className="min-h-11 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50] sm:col-span-2"
                        type="submit"
                    >
                        Buat akun
                    </button>
                </form>
            )}
            <section className="mt-5 rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6]">
                <div className="flex flex-col gap-3 border-b border-[#d4ddd6] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-[#587068]">
                        Menampilkan{" "}
                        {sortedUsers.length
                            ? (currentPage - 1) * rowsPerPage + 1
                            : 0}
                        –
                        {Math.min(
                            currentPage * rowsPerPage,
                            sortedUsers.length,
                        )}{" "}
                        dari {sortedUsers.length} akun
                    </p>
                    <label className="relative block">
                        <span className="sr-only">Cari akun</span>
                        <input
                            className="min-h-11 w-full rounded-xl border border-[#aebfb6] bg-white py-2 pl-3 pr-10 text-sm text-[#183f37] placeholder:text-[#6c8179] sm:w-72"
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Cari nama, username, email..."
                            type="search"
                            value={search}
                        />
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#315b50]"
                        >
                            ⌕
                        </span>
                    </label>
                </div>
                <div className="sm:hidden">
                    {visibleUsers.length ? (
                        visibleUsers.map((account) => {
                            const locked = account.role === "super_admin";
                            return (
                                <article
                                    className="border-b border-[#e0e7e1] p-4 last:border-b-0"
                                    key={account.id}
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <h2 className="break-words font-serif text-lg font-bold text-[#183f37]">
                                                {account.first_name}{" "}
                                                {account.last_name}
                                            </h2>
                                            <p className="mt-1 break-all text-sm text-[#49665d]">
                                                {account.email}
                                            </p>
                                            <p className="mt-1 text-xs text-[#587068]">
                                                @{account.username} ·{" "}
                                                {createdAt(account.created_at)}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                                            {accountAccesses(account).map(
                                                (role) => (
                                                    <span
                                                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${role === "super_admin" ? "bg-[#f5eff9] text-[#6b1742]" : role === "management" ? "bg-[#f0e5fb] text-[#6b1742]" : "bg-[#edf3ee] text-[#315b50]"}`}
                                                        key={role}
                                                    >
                                                        {accountTypeLabel(role)}
                                                    </span>
                                                ),
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        className="mt-4 min-h-11 w-full rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee] disabled:cursor-not-allowed disabled:opacity-50"
                                        disabled={locked}
                                        onClick={() =>
                                            setEditingAccount(account)
                                        }
                                        type="button"
                                    >
                                        {locked ? "Akun sistem" : "Edit akses"}
                                    </button>
                                </article>
                            );
                        })
                    ) : (
                        <p className="px-5 py-10 text-center text-sm text-[#587068]">
                            {search
                                ? "Akun yang dicari tidak ditemukan."
                                : "Belum ada akun."}
                        </p>
                    )}
                </div>
                <div className="hidden overflow-x-auto sm:block">
                    <table className="min-w-[59rem] w-full border-collapse text-left text-sm">
                        <thead className="border-b border-[#d4ddd6] bg-[#edf3ee] text-xs text-[#315b50]">
                            <tr>
                                <th className="w-16 px-5 py-4 font-semibold">
                                    No.
                                </th>
                                {[
                                    ["name", "Nama"],
                                    ["username", "Username"],
                                    ["email", "Email"],
                                    [null, "Access system"],
                                    ["created_at", "Dibuat"],
                                ].map(([key, label]) => (
                                    <th
                                        className="px-5 py-4 font-semibold"
                                        key={label}
                                    >
                                        {key ? (
                                            <button
                                                className="inline-flex min-h-8 items-center gap-1 hover:text-[#183f37]"
                                                onClick={() => updateSort(key)}
                                                type="button"
                                            >
                                                {label}
                                            </button>
                                        ) : (
                                            label
                                        )}
                                    </th>
                                ))}
                                <th className="px-5 py-4 text-right font-semibold">
                                    Aksi
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {visibleUsers.map((account, index) => {
                                const locked = account.role === "super_admin";
                                return (
                                    <tr
                                        className="border-b border-[#e0e7e1] last:border-b-0"
                                        key={account.id}
                                    >
                                        <td className="px-5 py-4 font-semibold text-[#49665d]">
                                            {(currentPage - 1) * rowsPerPage + index + 1}
                                        </td>
                                        <td className="px-5 py-4 font-semibold text-[#183f37]">
                                            {account.first_name}{" "}
                                            {account.last_name}
                                        </td>
                                        <td className="px-5 py-4 text-[#49665d]">
                                            {account.username}
                                        </td>
                                        <td className="px-5 py-4 text-[#49665d]">
                                            {account.email}
                                        </td>
                                        <td className="px-5 py-4">
                                            <div className="flex flex-wrap gap-1.5">
                                                {accountAccesses(account).map(
                                                    (role) => (
                                                        <span
                                                            className={`rounded-full px-3 py-1 text-xs font-bold ${role === "super_admin" ? "bg-[#f5eff9] text-[#6b1742]" : role === "management" ? "bg-[#f0e5fb] text-[#6b1742]" : "bg-[#edf3ee] text-[#315b50]"}`}
                                                            key={role}
                                                        >
                                                            {accountTypeLabel(
                                                                role,
                                                            )}
                                                        </span>
                                                    ),
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-5 py-4 whitespace-nowrap text-[#49665d]">
                                            {createdAt(account.created_at)}
                                        </td>
                                        <td className="px-5 py-4 text-right">
                                            <button
                                                className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]"
                                                disabled={locked}
                                                onClick={() =>
                                                    setEditingAccount(account)
                                                }
                                                type="button"
                                            >
                                                Edit
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                {pageCount > 1 && (
                    <div className="flex justify-end gap-2 p-4">
                        <button
                            className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm"
                            disabled={currentPage === 1}
                            onClick={() => setPage(currentPage - 1)}
                            type="button"
                        >
                            Sebelumnya
                        </button>
                        <button
                            className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm"
                            disabled={currentPage === pageCount}
                            onClick={() => setPage(currentPage + 1)}
                            type="button"
                        >
                            Berikutnya
                        </button>
                    </div>
                )}
            </section>
            {editingAccount &&
                (() => {
                    const draft = draftFor(editingAccount);
                    const locked = editingAccount.role === "super_admin";
                    return (
                        <div
                            aria-label={`Edit akun ${editingAccount.username}`}
                            aria-modal="true"
                            className="fixed inset-0 z-50 grid place-items-center bg-[#183f37]/55 p-4"
                            role="dialog"
                        >
                            <section className="w-full max-w-lg rounded-2xl bg-[#fbfaf6] p-5 shadow-2xl sm:p-7">
                                <div className="flex items-start justify-between gap-4">
                                    <div>
                                        <p className="text-sm font-semibold tracking-[0.12em] text-[#b55234]">
                                            PENGATURAN AKUN
                                        </p>
                                        <h2 className="mt-2 font-serif text-3xl font-bold">
                                            Edit akses
                                        </h2>
                                        <p className="mt-2 text-sm text-[#587068]">
                                            {editingAccount.first_name}{" "}
                                            {editingAccount.last_name}
                                        </p>
                                    </div>
                                    <button
                                        aria-label="Tutup modal edit akun"
                                        className="min-h-11 min-w-11 rounded-xl border border-[#aebfb6] text-lg font-semibold text-[#315b50] hover:bg-[#edf3ee]"
                                        onClick={() => setEditingAccount(null)}
                                        type="button"
                                    >
                                        ×
                                    </button>
                                </div>
                                <div className="mt-6 grid gap-4">
                                    <fieldset className="grid gap-2 text-sm font-semibold text-[#49665d]">
                                        <legend>Status akses</legend>
                                        <p className="text-xs font-normal leading-5 text-[#587068]">
                                            Pilih satu atau kedua akses sesuai
                                            kebutuhan akun.
                                        </p>
                                        <div className="grid gap-2 sm:grid-cols-2">
                                            {[
                                                ["employee", "Employee"],
                                                ["management", "Management"],
                                            ].map(([value, label]) => (
                                                <label
                                                    className="flex min-h-11 items-center gap-3 rounded-xl border border-[#d4ddd6] bg-white px-3"
                                                    key={value}
                                                >
                                                    <input
                                                        checked={draft.accesses.includes(
                                                            value,
                                                        )}
                                                        disabled={
                                                            locked ||
                                                            (draft.accesses
                                                                .length === 1 &&
                                                                draft.accesses.includes(
                                                                    value,
                                                                ))
                                                        }
                                                        onChange={() =>
                                                            updateDraft(
                                                                editingAccount,
                                                                {
                                                                    accesses:
                                                                        draft.accesses.includes(
                                                                            value,
                                                                        )
                                                                            ? draft.accesses.filter(
                                                                                  (
                                                                                      access,
                                                                                  ) =>
                                                                                      access !==
                                                                                      value,
                                                                              )
                                                                            : [
                                                                                  ...draft.accesses,
                                                                                  value,
                                                                              ],
                                                                },
                                                            )
                                                        }
                                                        type="checkbox"
                                                    />
                                                    {label}
                                                </label>
                                            ))}
                                        </div>
                                    </fieldset>
                                    {draft.accesses.includes("management") && (
                                        <>
                                            <label className="grid gap-1.5 text-sm font-semibold text-[#49665d]">
                                                Role jabatan
                                                <Select
                                                    classNamePrefix="role-select"
                                                    isDisabled={locked}
                                                    isClearable
                                                    isSearchable
                                                    onChange={(option) =>
                                                        updateDraft(
                                                            editingAccount,
                                                            {
                                                                role_id:
                                                                    option?.value ??
                                                                    "",
                                                            },
                                                        )
                                                    }
                                                    options={
                                                        managementRoleOptions
                                                    }
                                                    placeholder="Pilih atau cari role jabatan..."
                                                    value={
                                                        managementRoleOptions.find(
                                                            (option) =>
                                                                option.value ===
                                                                draft.role_id,
                                                        ) ?? null
                                                    }
                                                />
                                            </label>
                                            <fieldset className="grid gap-2">
                                                <legend className="text-sm font-semibold text-[#49665d]">
                                                    Kategori penugasan
                                                </legend>
                                                <p className="text-xs leading-5 text-[#587068]">
                                                    Hanya tiket dari kategori
                                                    terpilih yang dapat
                                                    ditangani akun ini.
                                                </p>
                                                <div className="flex flex-wrap gap-2">
                                                    {categories.map(
                                                        (category) => (
                                                            <label
                                                                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#d4ddd6] bg-white px-3 text-sm text-[#315b50]"
                                                                key={
                                                                    category.id
                                                                }
                                                            >
                                                                <input
                                                                    checked={draft.category_ids.includes(
                                                                        category.id,
                                                                    )}
                                                                    disabled={
                                                                        locked
                                                                    }
                                                                    onChange={() =>
                                                                        updateDraft(
                                                                            editingAccount,
                                                                            {
                                                                                category_ids:
                                                                                    toggleCategory(
                                                                                        category.id,
                                                                                        draft.category_ids,
                                                                                    ),
                                                                            },
                                                                        )
                                                                    }
                                                                    type="checkbox"
                                                                />
                                                                {category.name}
                                                            </label>
                                                        ),
                                                    )}
                                                </div>
                                            </fieldset>
                                        </>
                                    )}
                                    <label className="flex min-h-11 items-center gap-3 rounded-xl border border-[#d4ddd6] bg-white px-3 text-sm font-semibold text-[#49665d]">
                                        <input
                                            checked={draft.is_active}
                                            disabled={locked}
                                            onChange={() =>
                                                updateDraft(editingAccount, {
                                                    is_active: !draft.is_active,
                                                })
                                            }
                                            type="checkbox"
                                        />
                                        Akun aktif
                                    </label>
                                </div>
                                <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                                    <button
                                        className="min-h-11 rounded-xl border border-[#aebfb6] px-4 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]"
                                        onClick={() => setEditingAccount(null)}
                                        type="button"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        className="min-h-11 rounded-xl bg-[#6b1742] px-4 text-sm font-semibold text-white hover:bg-[#841f55] disabled:cursor-not-allowed disabled:opacity-60"
                                        disabled={locked}
                                        onClick={() => {
                                            saveAccess(editingAccount);
                                            setEditingAccount(null);
                                        }}
                                        type="button"
                                    >
                                        Simpan perubahan
                                    </button>
                                </div>
                            </section>
                        </div>
                    );
                })()}
        </section>
    );
}

function Roles() {
    const [roles, setRoles] = useState([]);
    const [form, setForm] = useState({ name: "", description: "" });
    const [editing, setEditing] = useState(null);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [sort, setSort] = useState({ key: "name", direction: "asc" });
    const protectedRoles = ["employee", "management", "super_admin"];
    const rowsPerPage = 5;
    const filteredRoles = roles.filter((role) =>
        `${role.name} ${role.description ?? ""}`
            .toLocaleLowerCase("id-ID")
            .includes(search.trim().toLocaleLowerCase("id-ID")),
    );
    const sortedRoles = [...filteredRoles].sort((left, right) => {
        const result = String(left[sort.key] ?? "").localeCompare(
            String(right[sort.key] ?? ""),
            "id-ID",
        );
        return sort.direction === "asc" ? result : -result;
    });
    const pageCount = Math.max(1, Math.ceil(sortedRoles.length / rowsPerPage));
    const currentPage = Math.min(page, pageCount);
    const visibleRoles = sortedRoles.slice(
        (currentPage - 1) * rowsPerPage,
        currentPage * rowsPerPage,
    );
    const updateSort = (key) =>
        setSort((current) => ({
            key,
            direction:
                current.key === key && current.direction === "asc"
                    ? "desc"
                    : "asc",
        }));
    const loadRoles = () =>
        jsonRequest("/management/roles")
            .then((data) => setRoles(data.roles ?? []))
            .catch((exception) => setError(exception.message));

    useEffect(() => {
        loadRoles();
    }, []);
    useEffect(() => {
        setPage(1);
    }, [search]);
    const save = async (event) => {
        event.preventDefault();
        setError("");
        try {
            if (editing)
                await jsonRequest(`/management/roles/${editing.id}`, {
                    method: "PATCH",
                    body: JSON.stringify(form),
                });
            else
                await jsonRequest("/management/roles", {
                    method: "POST",
                    body: JSON.stringify(form),
                });
            setForm({ name: "", description: "" });
            setEditing(null);
            loadRoles();
        } catch (exception) {
            setError(exception.message);
        }
    };
    const remove = async (role) => {
        if (!window.confirm(`Hapus role ${role.name}?`)) return;
        setError("");
        try {
            await jsonRequest(`/management/roles/${role.id}`, {
                method: "DELETE",
            });
            loadRoles();
        } catch (exception) {
            setError(exception.message);
        }
    };

    return (
        <section>
            <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                SUPER ADMIN
            </p>
            <h1 className="mt-2 font-serif text-4xl font-bold">
                Role &amp; hak akses
            </h1>
            <p className="mt-2 text-sm leading-6 text-[#587068]">
                Tambahkan role untuk kebutuhan organisasi. Role bawaan sistem
                dilindungi agar akses utama tetap aman.
            </p>
            {error && <Notice>{error}</Notice>}
            <form
                className="mt-7 grid gap-3 rounded-[1.5rem] border border-[#d4ddd6] bg-[#fbfaf6] p-5 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end"
                onSubmit={save}
            >
                <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                    Nama role
                    <input
                        className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                        onChange={(event) =>
                            setForm({ ...form, name: event.target.value })
                        }
                        required
                        value={form.name}
                    />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                    Deskripsi hak akses
                    <input
                        className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal"
                        onChange={(event) =>
                            setForm({
                                ...form,
                                description: event.target.value,
                            })
                        }
                        value={form.description}
                    />
                </label>
                <div className="flex gap-2">
                    <button
                        className="min-h-11 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50]"
                        type="submit"
                    >
                        {editing ? "Simpan role" : "Tambah role"}
                    </button>
                    {editing && (
                        <button
                            className="min-h-11 rounded-xl border border-[#aebfb6] px-4 text-sm font-semibold"
                            onClick={() => {
                                setEditing(null);
                                setForm({ name: "", description: "" });
                            }}
                            type="button"
                        >
                            Batal
                        </button>
                    )}
                </div>
            </form>
            <section className="mt-5 rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6]">
                <div className="flex flex-col gap-3 border-b border-[#d4ddd6] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-[#587068]">
                        Menampilkan{" "}
                        {sortedRoles.length
                            ? (currentPage - 1) * rowsPerPage + 1
                            : 0}
                        –
                        {Math.min(
                            currentPage * rowsPerPage,
                            sortedRoles.length,
                        )}{" "}
                        dari {sortedRoles.length} role
                    </p>
                    <label className="relative block">
                        <span className="sr-only">Cari role</span>
                        <input
                            className="min-h-11 w-full rounded-xl border border-[#aebfb6] bg-white py-2 pl-3 pr-10 text-sm text-[#183f37] placeholder:text-[#6c8179] sm:w-72"
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Cari nama atau deskripsi..."
                            type="search"
                            value={search}
                        />
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#315b50]"
                        >
                            ⌕
                        </span>
                    </label>
                </div>
                <div className="sm:hidden">
                    {visibleRoles.length ? (
                        visibleRoles.map((role) => (
                            <article
                                className="border-b border-[#e0e7e1] p-4 last:border-b-0"
                                key={role.id}
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h2 className="break-words font-serif text-lg font-bold text-[#183f37]">
                                            {role.name}
                                        </h2>
                                        <p className="mt-1 text-sm leading-5 text-[#49665d]">
                                            {role.description ||
                                                "Deskripsi hak akses belum diisi."}
                                        </p>
                                    </div>
                                    {protectedRoles.includes(role.name) && (
                                        <span className="shrink-0 rounded-full bg-[#edf3ee] px-3 py-1 text-xs font-bold text-[#315b50]">
                                            Role sistem
                                        </span>
                                    )}
                                </div>
                                {!protectedRoles.includes(role.name) && (
                                    <div className="mt-4 grid grid-cols-2 gap-2">
                                        <button
                                            className="min-h-11 rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]"
                                            onClick={() => {
                                                setEditing(role);
                                                setForm({
                                                    name: role.name,
                                                    description:
                                                        role.description ?? "",
                                                });
                                            }}
                                            type="button"
                                        >
                                            Ubah
                                        </button>
                                        <button
                                            className="min-h-11 rounded-xl border border-[#e8c4b3] px-3 text-sm font-semibold text-[#9b482c] hover:bg-[#fff4ee]"
                                            onClick={() => remove(role)}
                                            type="button"
                                        >
                                            Hapus
                                        </button>
                                    </div>
                                )}
                            </article>
                        ))
                    ) : (
                        <p className="px-5 py-10 text-center text-sm text-[#587068]">
                            {search
                                ? "Role yang dicari tidak ditemukan."
                                : "Belum ada role."}
                        </p>
                    )}
                </div>
                <div className="hidden overflow-x-auto sm:block">
                    <table className="min-w-[44rem] w-full border-collapse text-left text-sm">
                        <thead className="border-b border-[#d4ddd6] bg-[#edf3ee] text-xs text-[#315b50]">
                            <tr>
                                <th className="w-16 px-5 py-4 font-semibold">
                                    No.
                                </th>
                                {[
                                    ["name", "Nama role"],
                                    ["description", "Deskripsi"],
                                ].map(([key, label]) => (
                                    <th
                                        className="px-5 py-4 font-semibold"
                                        key={key}
                                    >
                                        <button
                                            className="inline-flex min-h-8 items-center gap-1 hover:text-[#183f37]"
                                            onClick={() => updateSort(key)}
                                            type="button"
                                        >
                                            {label}
                                        </button>
                                    </th>
                                ))}
                                <th className="px-5 py-4 text-right font-semibold">
                                    Aksi
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {visibleRoles.length ? (
                                visibleRoles.map((role, index) => (
                                    <tr
                                        className="border-b border-[#e0e7e1] last:border-b-0"
                                        key={role.id}
                                    >
                                        <td className="px-5 py-4 font-semibold text-[#49665d]">
                                            {(currentPage - 1) * rowsPerPage + index + 1}
                                        </td>
                                        <td className="px-5 py-4 font-semibold text-[#183f37]">
                                            {role.name}
                                        </td>
                                        <td className="max-w-xl px-5 py-4 text-[#49665d]">
                                            {role.description ||
                                                "Deskripsi hak akses belum diisi."}
                                        </td>
                                        <td className="px-5 py-4">
                                            <div className="flex justify-end gap-2">
                                                {protectedRoles.includes(
                                                    role.name,
                                                ) ? (
                                                    <span className="rounded-full bg-[#edf3ee] px-3 py-2 text-xs font-bold text-[#315b50]">
                                                        Role sistem
                                                    </span>
                                                ) : (
                                                    <>
                                                        <button
                                                            className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm font-semibold"
                                                            onClick={() => {
                                                                setEditing(
                                                                    role,
                                                                );
                                                                setForm({
                                                                    name: role.name,
                                                                    description:
                                                                        role.description ??
                                                                        "",
                                                                });
                                                            }}
                                                            type="button"
                                                        >
                                                            Ubah
                                                        </button>
                                                        <button
                                                            className="min-h-10 rounded-xl bg-[#fff1e8] px-3 text-sm font-semibold text-[#9b482c]"
                                                            onClick={() =>
                                                                remove(role)
                                                            }
                                                            type="button"
                                                        >
                                                            Hapus
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        className="px-5 py-10 text-center text-sm text-[#587068]"
                                        colSpan="4"
                                    >
                                        Role yang dicari tidak ditemukan.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                {pageCount > 1 && (
                    <div className="flex justify-end gap-2 p-4">
                        <button
                            className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm"
                            disabled={currentPage === 1}
                            onClick={() => setPage(currentPage - 1)}
                            type="button"
                        >
                            Sebelumnya
                        </button>
                        <button
                            className="min-h-10 rounded-xl border border-[#aebfb6] px-3 text-sm"
                            disabled={currentPage === pageCount}
                            onClick={() => setPage(currentPage + 1)}
                            type="button"
                        >
                            Berikutnya
                        </button>
                    </div>
                )}
            </section>
        </section>
    );
}

function Reports({ categories }) {
    const [filters, setFilters] = useState({
        date_from: "",
        date_to: "",
        category_id: "",
    });
    const [report, setReport] = useState(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    const queryString = (source = filters) => {
        const params = new URLSearchParams();
        if (source.date_from) params.set("date_from", source.date_from);
        if (source.date_to) params.set("date_to", source.date_to);
        if (source.category_id) params.set("category_id", source.category_id);
        return params.toString();
    };
    const loadReport = async (source = filters) => {
        setLoading(true);
        setError("");
        try {
            const query = queryString(source);
            const data = await jsonRequest(
                `/management/reports${query ? `?${query}` : ""}`,
            );
            setReport(data.report ?? null);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        loadReport();
    }, []);

    const summary = report?.summary ?? {};
    const cards = [
        ["Total tiket", summary.total ?? 0],
        ["Baru", summary.new ?? 0],
        ["Diproses", summary.in_progress ?? 0],
        ["Menunggu karyawan", summary.waiting_employee ?? 0],
        ["Selesai", summary.completed ?? 0],
        ["Melewati SLA", summary.overdue ?? 0],
    ];
    const categoryOptions = [
        { value: "", label: "Semua kategori" },
        ...categories.map((category) => ({
            value: category.id,
            label: category.name,
        })),
    ];
    return (
        <section>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                        LAPORAN TIKET
                    </p>
                    <h1 className="mt-2 font-serif text-4xl font-bold">
                        Ringkasan penanganan
                    </h1>
                    <p className="mt-2 text-sm leading-6 text-[#587068]">
                        Data mengikuti kategori penugasan akun Anda.
                    </p>
                </div>
                <button
                    className="min-h-11 rounded-xl border border-[#aebfb6] bg-[#fbfaf6] px-4 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]"
                    onClick={() => {
                        const query = queryString();
                        window.location.assign(
                            `/management/reports/export${query ? `?${query}` : ""}`,
                        );
                    }}
                    type="button"
                >
                    Ekspor Excel
                </button>
            </div>
            <form
                className="mt-6 grid grid-cols-2 gap-4 rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6] p-5 sm:grid-cols-[1fr_1fr_1.4fr_auto] sm:items-end"
                onSubmit={(event) => {
                    event.preventDefault();
                    loadReport();
                }}
            >
                <label className="grid min-w-0 gap-1.5 text-sm font-semibold text-[#49665d]">
                    Dari
                    <input
                        className="min-h-11 min-w-0 rounded-xl border border-[#aebfb6] bg-white px-3 font-normal"
                        onChange={(event) =>
                            setFilters({
                                ...filters,
                                date_from: event.target.value,
                            })
                        }
                        type="date"
                        value={filters.date_from}
                    />
                </label>
                <label className="grid min-w-0 gap-1.5 text-sm font-semibold text-[#49665d]">
                    Sampai
                    <input
                        className="min-h-11 min-w-0 rounded-xl border border-[#aebfb6] bg-white px-3 font-normal"
                        onChange={(event) =>
                            setFilters({
                                ...filters,
                                date_to: event.target.value,
                            })
                        }
                        type="date"
                        value={filters.date_to}
                    />
                </label>
                <div className="col-span-2 sm:col-span-1">
                    <SearchableSelect
                        label="Kategori"
                        onChange={(categoryId) =>
                            setFilters({ ...filters, category_id: categoryId })
                        }
                        options={categoryOptions}
                        value={filters.category_id}
                    />
                </div>
                <button
                    className="col-span-2 min-h-11 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50] sm:col-span-1"
                    type="submit"
                >
                    Terapkan
                </button>
            </form>
            {error && (
                <p className="mt-4 rounded-xl bg-[#fff4ee] px-4 py-3 text-sm text-[#8e4129]">
                    {error}
                </p>
            )}
            {loading ? (
                <p className="mt-6 rounded-2xl border border-dashed border-[#b9c9bf] px-5 py-12 text-center text-sm text-[#587068]">
                    Memuat laporan...
                </p>
            ) : (
                <>
                    <div className="mt-6 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3">
                        {cards.map(([label, value]) => (
                            <article
                                className="min-w-0 rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6] p-3.5 sm:p-5"
                                key={label}
                            >
                                <p className="min-h-8 text-xs leading-4 text-[#587068] sm:min-h-0 sm:text-sm sm:leading-normal">
                                    {label}
                                </p>
                                <p className="mt-1 font-serif text-2xl font-bold leading-none text-[#183f37] sm:mt-2 sm:text-3xl sm:leading-normal">
                                    {value}
                                </p>
                            </article>
                        ))}
                    </div>
                    <div className="mt-6 grid gap-6 lg:grid-cols-2">
                        <section className="rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6]">
                            <h2 className="border-b border-[#d4ddd6] px-5 py-4 font-serif text-2xl font-bold">
                                Status tiket
                            </h2>
                            <div className="divide-y divide-[#e0e7e1]">
                                {report?.by_status?.length ? (
                                    report.by_status.map((item) => (
                                        <div
                                            className="flex justify-between px-5 py-3 text-sm"
                                            key={item.status}
                                        >
                                            <span>{item.status}</span>
                                            <strong>{item.total}</strong>
                                        </div>
                                    ))
                                ) : (
                                    <p className="px-5 py-8 text-sm text-[#587068]">
                                        Belum ada data pada periode ini.
                                    </p>
                                )}
                            </div>
                        </section>
                        <section className="rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6]">
                            <h2 className="border-b border-[#d4ddd6] px-5 py-4 font-serif text-2xl font-bold">
                                Per kategori
                            </h2>
                            <div className="divide-y divide-[#e0e7e1]">
                                {report?.by_category?.length ? (
                                    report.by_category.map((item) => (
                                        <div
                                            className="flex justify-between gap-4 px-5 py-3 text-sm"
                                            key={item.id}
                                        >
                                            <span>{item.name}</span>
                                            <strong>{item.total}</strong>
                                        </div>
                                    ))
                                ) : (
                                    <p className="px-5 py-8 text-sm text-[#587068]">
                                        Belum ada data pada periode ini.
                                    </p>
                                )}
                            </div>
                        </section>
                    </div>
                    <p className="mt-4 text-xs text-[#587068]">
                        Dibuat{" "}
                        {report?.generated_at
                            ? new Intl.DateTimeFormat("id-ID", {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                              }).format(new Date(report.generated_at))
                            : "-"}
                        .
                    </p>
                </>
            )}
        </section>
    );
}

function KnowledgeSearchReport() {
    const [keywords, setKeywords] = useState([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        jsonRequest("/management/knowledge-searches")
            .then((data) => setKeywords(data.keywords ?? []))
            .catch((exception) => setError(exception.message))
            .finally(() => setLoading(false));
    }, []);

    return (
        <section>
            <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                LAPORAN PENCARIAN
            </p>
            <h1 className="mt-2 font-serif text-4xl font-bold">
                Kata kunci Knowledge
            </h1>
            <p className="mt-2 text-sm leading-6 text-[#587068]">
                Rekap pencarian Knowledge oleh karyawan, diurutkan dari yang paling sering dicari.
            </p>
            {error && <Notice>{error}</Notice>}
            {loading ? (
                <p className="mt-6 rounded-2xl border border-dashed border-[#b9c9bf] px-5 py-12 text-center text-sm text-[#587068]">
                    Memuat laporan pencarian...
                </p>
            ) : keywords.length === 0 ? (
                <p className="mt-6 rounded-2xl border border-dashed border-[#b9c9bf] px-5 py-12 text-center text-sm leading-6 text-[#587068]">
                    Belum ada kata kunci Knowledge yang dicari karyawan.
                </p>
            ) : (
                <div className="mt-6 overflow-hidden rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6]">
                    <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-4 border-b border-[#d4ddd6] px-5 py-3 text-xs font-semibold text-[#587068] sm:grid-cols-[minmax(0,1fr)_7rem_11rem]">
                        <span>Kata kunci</span><span className="text-right">Dicari</span><span className="hidden text-right sm:block">Terakhir dicari</span>
                    </div>
                    {keywords.map((item) => (
                        <article className="grid grid-cols-[minmax(0,1fr)_5rem] gap-4 border-b border-[#e0e7e1] px-5 py-4 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_7rem_11rem]" key={item.keyword}>
                            <p className="break-words font-semibold text-[#183f37]">{item.keyword}</p>
                            <p className="text-right font-semibold text-[#315b50]">{item.search_count}×</p>
                            <time className="hidden text-right text-sm text-[#587068] sm:block">{new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(item.last_searched_at))}</time>
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
}

export default function ManagementPortal() {
    const [user, setUser] = useState(null);
    const [view, setView] = useState("dashboard");
    const [suggestions, setSuggestions] = useState([]);
    const [categories, setCategories] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [knowledgeDepartments, setKnowledgeDepartments] = useState([]);
    const [users, setUsers] = useState([]);
    const [roles, setRoles] = useState([]);
    const [notice, setNotice] = useState("");
    const [liveNotice, setLiveNotice] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [ticketSearch, setTicketSearch] = useState("");
    const [responseFilter, setResponseFilter] = useState("all");
    const [categoryFilter, setCategoryFilter] = useState("all");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [ticketPage, setTicketPage] = useState(1);
    const [pagination, setPagination] = useState({
        current_page: 1,
        last_page: 1,
        total: 0,
    });
    const [detailTicket, setDetailTicket] = useState(null);
    const [notifications, setNotifications] = useState([]);
    const [notificationOpen, setNotificationOpen] = useState(false);
    const [masterDataOpen, setMasterDataOpen] = useState(false);
    const [reportsOpen, setReportsOpen] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const notificationReady = useRef(false);
    const unreadNotificationIds = useRef(new Set());
    const ticketFiltersRef = useRef({
        page: 1,
        search: "",
        response: "all",
        from: "",
        to: "",
        category: "all",
    });
    const [dashboard, setDashboard] = useState({
        total_tickets: 0,
        today_tickets: 0,
        anonymous_tickets: 0,
        management_responses: 0,
        active_categories: 0,
        recent_tickets: [],
        category_complaints: [],
    });
    const [dashboardFilters, setDashboardFilters] = useState({
        date_from: "",
        date_to: "",
        category_id: "",
        status: "",
        priority: "",
        anonymity: "",
    });

    const dashboardQuery = (filters) => {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([key, value]) => {
            if (value) params.set(key, value);
        });

        return params.toString();
    };

    const applyDashboardFilters = async (filters) => {
        setDashboardFilters(filters);
        try {
            setError("");
            const query = dashboardQuery(filters);
            const data = await jsonRequest(
                `/management/dashboard${query ? `?${query}` : ""}`,
            );
            setDashboard(data.dashboard ?? {});
        } catch (exception) {
            setError(exception.message);
        }
    };

    const load = async (
        account = user,
        page = ticketPage,
        search = ticketSearch,
        response = responseFilter,
        from = dateFrom,
        to = dateTo,
        category = categoryFilter,
        silent = false,
    ) => {
        if (!account) return;
        if (!silent) setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams({ page: String(page) });
            if (search.trim()) params.set("search", search.trim());
            if (response !== "all") params.set("response_filter", response);
            if (from) params.set("date_from", from);
            if (to) params.set("date_to", to);
            if (category !== "all") params.set("category_id", category);
            const dashboardFilterQuery = dashboardQuery(dashboardFilters);
            const requests = [
                jsonRequest(`/management/suggestions?${params.toString()}`),
                jsonRequest("/management/ticket-categories"),
                jsonRequest(`/management/dashboard${dashboardFilterQuery ? `?${dashboardFilterQuery}` : ""}`),
                jsonRequest("/management/knowledge-departments"),
            ];
            if (account.role === "super_admin")
                requests.push(
                    jsonRequest("/management/users"),
                    jsonRequest("/management/departments"),
                );
            const [ticketData, categoryData, dashboardData, knowledgeDepartmentData, userData, departmentData] =
                await Promise.all(requests);
            setSuggestions(ticketData.suggestions ?? []);
            setPagination(
                ticketData.pagination ?? {
                    current_page: 1,
                    last_page: 1,
                    total: 0,
                },
            );
            setCategories(categoryData.categories ?? []);
            setDashboard(dashboardData.dashboard ?? {});
            setKnowledgeDepartments(knowledgeDepartmentData.departments ?? []);
            setUsers(userData?.users ?? []);
            setRoles(userData?.roles ?? []);
            setDepartments(departmentData?.departments ?? []);
        } catch (exception) {
            setError(exception.message);
        } finally {
            if (!silent) setLoading(false);
        }
    };

    const loadNotifications = async () => {
        try {
            const data = await jsonRequest("/management/notifications");
            const incoming = data.notifications ?? [];
            const unreadIds = new Set(
                incoming
                    .filter((notification) => !notification.read_at)
                    .map((notification) => notification.id),
            );
            const newTickets = incoming.filter(
                (notification) =>
                    notification.type === "new_ticket" &&
                    !notification.read_at &&
                    !unreadNotificationIds.current.has(notification.id),
            );
            if (notificationReady.current && newTickets.length)
                setLiveNotice(
                    newTickets.length === 1
                        ? `Tiket baru masuk: ${newTickets[0].body}`
                        : `${newTickets.length} tiket baru masuk.`,
                );
            notificationReady.current = true;
            unreadNotificationIds.current = unreadIds;
            setNotifications(incoming);
        } catch (_) {}
    };

    useEffect(() => {
        ticketFiltersRef.current = {
            page: ticketPage,
            search: ticketSearch,
            response: responseFilter,
            from: dateFrom,
            to: dateTo,
            category: categoryFilter,
        };
    }, [ticketPage, ticketSearch, responseFilter, dateFrom, dateTo, categoryFilter]);

    useEffect(() => {
        jsonRequest("/management/auth/user")
            .then(({ user: account }) => {
                setUser(account);
                load(account);
            })
            .catch(() => setLoading(false));
    }, []);
    useEffect(() => {
        if (!user) return undefined;
        const refreshIncomingTickets = () => {
            loadNotifications();
            const filters = ticketFiltersRef.current;
            load(
                user,
                filters.page,
                filters.search,
                filters.response,
                filters.from,
                filters.to,
                filters.category,
                true,
            );
        };
        refreshIncomingTickets();

        const pollingId = window.setInterval(refreshIncomingTickets, 30000);
        if (!import.meta.env.VITE_REVERB_APP_KEY)
            return () => window.clearInterval(pollingId);

        const isLocalPage = ["localhost", "127.0.0.1"].includes(
            window.location.hostname,
        );
        const configuredHost = import.meta.env.VITE_REVERB_HOST;
        const useConfiguredEndpoint =
            Boolean(configuredHost) &&
            (isLocalPage ||
                !["localhost", "127.0.0.1"].includes(configuredHost));
        const scheme = useConfiguredEndpoint
            ? (import.meta.env.VITE_REVERB_SCHEME ?? "http")
            : window.location.protocol.replace(":", "");
        const port = Number(
            useConfiguredEndpoint
                ? (import.meta.env.VITE_REVERB_PORT ?? (scheme === "https" ? 443 : 80))
                : (scheme === "https" ? 443 : 80),
        );
        const echo = new Echo({
            broadcaster: "reverb",
            key: import.meta.env.VITE_REVERB_APP_KEY,
            Pusher,
            wsHost: useConfiguredEndpoint
                ? configuredHost
                : window.location.hostname,
            wsPort: port,
            wssPort: port,
            forceTLS: scheme === "https",
            enabledTransports: ["ws", "wss"],
        });
        const channel = echo
            .private(`App.Models.User.${user.id}`)
            .listen(".ticket.created", refreshIncomingTickets);

        return () => {
            window.clearInterval(pollingId);
            channel.stopListening(".ticket.created");
            echo.disconnect();
        };
    }, [user?.id]);

    const perform = async (action, success) => {
        setError("");
        setNotice("");
        try {
            await action();
            setNotice(success);
            await load();
        } catch (exception) {
            setError(exception.message);
        }
    };
    const signOut = async () => {
        await jsonRequest("/management/auth/logout", { method: "POST" });
        setUser(null);
        setSuggestions([]);
        setCategories([]);
        setDepartments([]);
        setKnowledgeDepartments([]);
        setUsers([]);
        setRoles([]);
    };
    const changeFilters = ({
        search,
        responseFilter: response,
        dateFrom: from,
        dateTo: to,
        categoryFilter: category,
    }) => {
        setTicketSearch(search);
        setResponseFilter(response);
        setDateFrom(from);
        setDateTo(to);
        setCategoryFilter(category);
        setTicketPage(1);
        load(user, 1, search, response, from, to, category);
    };
    const openTicket = async (id) => {
        if (id === "page:previous" || id === "page:next") {
            const page =
                id === "page:previous" ? ticketPage - 1 : ticketPage + 1;
            setTicketPage(page);
            await load(user, page);
            return;
        }
        try {
            setError("");
            setDetailTicket(
                (await jsonRequest(`/management/suggestions/${id}`)).suggestion,
            );
        } catch (exception) {
            setError(exception.message);
        }
    };
    const replyToTicket = async (id, body, knowledge) => {
        try {
            const data = await jsonRequest(
                `/management/suggestions/${id}/messages`,
                {
                    method: "POST",
                    body: JSON.stringify({ body, ...knowledge }),
                },
            );
            setDetailTicket((ticket) =>
                ticket
                    ? {
                          ...ticket,
                          messages: [...(ticket.messages ?? []), data.message],
                      }
                    : ticket,
            );
            setNotice(
                data.published_as_knowledge
                    ? "Respons berhasil dikirim dan disimpan sebagai Knowledge."
                    : "Respons berhasil dikirim.",
            );
            return true;
        } catch (exception) {
            setError(exception.message);
            return false;
        }
    };
    const loadTicketKnowledge = async (ticketId, query) => {
        const data = await jsonRequest(
            `/management/suggestions/${ticketId}/knowledge?q=${encodeURIComponent(query)}`,
        );
        return data.articles ?? [];
    };
    const updateTicketReply = async (ticketId, messageId, body) => {
        try {
            const data = await jsonRequest(
                `/management/suggestions/${ticketId}/messages/${messageId}`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ body }),
                },
            );
            setDetailTicket((ticket) =>
                ticket
                    ? {
                          ...ticket,
                          messages: ticket.messages.map((message) =>
                              message.id === messageId ? data.message : message,
                          ),
                      }
                    : ticket,
            );
            setNotice("Respons berhasil diperbarui.");
            return true;
        } catch (exception) {
            setError(exception.message);
            return false;
        }
    };
    const deleteTicketReply = async (ticketId, messageId) => {
        try {
            const data = await jsonRequest(
                `/management/suggestions/${ticketId}/messages/${messageId}`,
                { method: "DELETE" },
            );
            setDetailTicket((ticket) =>
                ticket
                    ? {
                          ...ticket,
                          messages: ticket.messages.filter(
                              (message) => message.id !== messageId,
                          ),
                      }
                    : ticket,
            );
            setNotice(data.message);
            return true;
        } catch (exception) {
            setError(exception.message);
            return false;
        }
    };
    const openNotification = async (notification) => {
        setNotificationOpen(false);
        try {
            if (!notification.read_at)
                await jsonRequest(
                    `/management/notifications/${notification.id}/read`,
                    { method: "PATCH" },
                );

            setNotifications((current) =>
                current.filter((item) => item.id !== notification.id),
            );
            if (notification.suggestion_id) {
                setView("tickets");
                await openTicket(notification.suggestion_id);
            }
        } catch (exception) {
            setError(exception.message);
        }
    };

    if (loading)
        return (
            <main className="min-h-screen bg-[#f5f1e8] px-5 py-8 text-[#183f37] sm:px-10 sm:py-12">
                <p className="mx-auto max-w-7xl rounded-2xl border border-dashed border-[#b9c9bf] bg-[#fbfaf6] px-5 py-12 text-center text-sm text-[#587068]">
                    Memuat area Management...
                </p>
            </main>
        );

    if (!user)
        return (
            <Login
                onLogin={() => window.location.replace("/management")}
            />
        );

    const menu = [
        { key: "dashboard", label: "Dashboard" },
        { key: "tickets", label: "Semua tiket" },
        { key: "knowledge", label: "Master Knowledge" },
        ...(user.role === "super_admin"
            ? [
                  { key: "accounts", label: "Akun & akses" },
                  { key: "roles", label: "Role" },
                  { key: "activity", label: "Log aktivitas" },
              ]
            : []),
    ];
    const masterDataExpanded = masterDataOpen;
    const reportsExpanded =
        reportsOpen || ["reports", "knowledge-search-report"].includes(view);
    const unreadCount = notifications.filter(
        (notification) => !notification.read_at,
    ).length;
    return (
        <main className="management-portal min-h-screen bg-[#f5f1e8] text-[#183f37]">
            <header className="border-b border-[#d4ddd6] bg-[#fbfaf6] lg:ml-64">
                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-10">
                    <div>
                        <p className="font-serif text-xl font-bold">
                            Swara Karyawan
                        </p>
                        <p className="text-xs font-semibold text-[#587068]">
                            Management
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            aria-controls="management-navigation"
                            aria-expanded={mobileMenuOpen}
                            aria-label="Buka menu"
                            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#aebfb6] px-3 text-[#315b50] hover:bg-[#edf3ee] lg:hidden"
                            onClick={() => setMobileMenuOpen(true)}
                            type="button"
                        >
                            <span aria-hidden="true" className="grid gap-1">
                                <span className="block h-0.5 w-5 rounded-full bg-current" />
                                <span className="block h-0.5 w-5 rounded-full bg-current" />
                                <span className="block h-0.5 w-5 rounded-full bg-current" />
                            </span>
                        </button>
                        <NotificationMenu
                            notifications={notifications}
                            onOpen={openNotification}
                            open={notificationOpen}
                            setOpen={setNotificationOpen}
                            unreadCount={unreadCount}
                        />
                        <p className="hidden text-right text-sm sm:block">
                            <span className="block font-semibold">
                                {user.first_name} {user.last_name}
                            </span>
                            <span className="text-xs text-[#587068]">
                                {user.role === "super_admin"
                                    ? "Super Admin"
                                    : "Management"}
                            </span>
                        </p>
                        <button
                            className="min-h-11 rounded-xl border border-[#aebfb6] px-4 text-sm font-semibold text-[#315b50] hover:bg-[#edf3ee]"
                            onClick={signOut}
                            type="button"
                        >
                            Keluar
                        </button>
                    </div>
                </div>
            </header>
            <div className="min-w-0 lg:ml-64">
                {mobileMenuOpen && (
                    <button
                        aria-label="Tutup menu"
                        className="fixed inset-0 z-40 bg-[#183f37]/45 lg:hidden"
                        onClick={() => setMobileMenuOpen(false)}
                        type="button"
                    />
                )}
                <nav
                    aria-label="Menu Management"
                    className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col gap-2 overflow-y-auto overscroll-contain border-r border-[#315b50] bg-[#183f37] px-4 py-6 transition-transform motion-reduce:transition-none ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"} lg:w-64 lg:translate-x-0`}
                    id="management-navigation"
                >
                    <div className="flex items-start justify-between gap-3 px-3 pb-5">
                        <div>
                            <p className="font-serif text-xl font-bold text-white">Swara Karyawan</p>
                            <p className="mt-1 text-xs font-semibold tracking-[0.14em] text-[#c9ddd1]">MANAGEMENT</p>
                        </div>
                        <button
                            aria-label="Sembunyikan menu"
                            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#dcebe1] hover:bg-[#315b50] lg:hidden"
                            onClick={() => setMobileMenuOpen(false)}
                            type="button"
                        >
                            <span aria-hidden="true" className="grid gap-1">
                                <span className="block h-0.5 w-5 rounded-full bg-current" />
                                <span className="block h-0.5 w-5 rounded-full bg-current" />
                                <span className="block h-0.5 w-5 rounded-full bg-current" />
                            </span>
                        </button>
                    </div>
                    {menu.flatMap((item) => [
                        <button
                            aria-pressed={view === item.key}
                            className={`min-h-11 shrink-0 rounded-xl px-4 text-left text-sm font-semibold ${view === item.key ? "bg-white text-[#183f37]" : "text-[#dcebe1] hover:bg-[#315b50]"} lg:w-full`}
                            key={item.key}
                            onClick={() => {
                                setDetailTicket(null);
                                setView(item.key);
                                setMobileMenuOpen(false);
                            }}
                            type="button"
                        >
                            {item.label}
                        </button>,
                        ...(user.role === "super_admin" && item.key === "dashboard"
                            ? [
                                  <div className="shrink-0 lg:pt-2" key="master-data">
                                      <button
                                          aria-controls="master-data-menu"
                                          aria-expanded={masterDataExpanded}
                                          className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-4 text-left text-sm font-semibold ${masterDataExpanded ? "bg-[#edf3ee] text-[#183f37]" : "text-[#dcebe1] hover:bg-[#315b50]"}`}
                                          onClick={() => setMasterDataOpen((open) => !open)}
                                          type="button"
                                      >
                                          Master Data
                                          <span aria-hidden="true">
                                              {masterDataExpanded ? "⌃" : "⌄"}
                                          </span>
                                      </button>
                                      {masterDataExpanded && (
                                          <div className="mt-2 space-y-2 lg:ml-3" id="master-data-menu">
                                              {[
                                                  { key: "departments", label: "Divisi" },
                                                  { key: "categories", label: "Kategori Masukan" },
                                              ].map((masterItem) => (
                                                  <button
                                                      aria-current={view === masterItem.key ? "page" : undefined}
                                                      className={`min-h-11 shrink-0 rounded-xl px-4 text-left text-sm font-semibold ${view === masterItem.key ? "bg-white text-[#183f37]" : "text-[#dcebe1] hover:bg-[#315b50]"} lg:w-full`}
                                                      key={masterItem.key}
                                                      onClick={() => {
                                                          setDetailTicket(null);
                                                          setView(masterItem.key);
                                                          setMasterDataOpen(true);
                                                          setMobileMenuOpen(false);
                                                      }}
                                                      type="button"
                                                  >
                                                      {masterItem.label}
                                                  </button>
                                              ))}
                                          </div>
                                      )}
                                  </div>,
                              ]
                            : []),
                        ...(item.key === "knowledge"
                            ? [
                                  <div className="shrink-0 lg:pt-2" key="reports">
                                      <button
                                          aria-controls="reports-menu"
                                          aria-expanded={reportsExpanded}
                                          className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-4 text-left text-sm font-semibold ${reportsExpanded ? "bg-[#edf3ee] text-[#183f37]" : "text-[#dcebe1] hover:bg-[#315b50]"}`}
                                          onClick={() => setReportsOpen((open) => !open)}
                                          type="button"
                                      >
                                          Report
                                          <span aria-hidden="true">
                                              {reportsExpanded ? "⌃" : "⌄"}
                                          </span>
                                      </button>
                                      {reportsExpanded && (
                                          <div className="mt-2 space-y-2 lg:ml-3" id="reports-menu">
                                              {[
                                                  { key: "reports", label: "Laporan Tiket" },
                                                  { key: "knowledge-search-report", label: "Laporan Pencarian" },
                                              ].map((reportItem) => (
                                                  <button
                                                      aria-current={view === reportItem.key ? "page" : undefined}
                                                      className={`min-h-11 shrink-0 rounded-xl px-4 text-left text-sm font-semibold ${view === reportItem.key ? "bg-white text-[#183f37]" : "text-[#dcebe1] hover:bg-[#315b50]"} lg:w-full`}
                                                      key={reportItem.key}
                                                      onClick={() => {
                                                          setDetailTicket(null);
                                                          setView(reportItem.key);
                                                          setReportsOpen(true);
                                                          setMobileMenuOpen(false);
                                                      }}
                                                      type="button"
                                                  >
                                                      {reportItem.label}
                                                  </button>
                                              ))}
                                          </div>
                                      )}
                                  </div>,
                              ]
                            : []),
                    ])}
                </nav>
                <div className="min-w-0 px-5 py-6 sm:px-10 lg:px-10 lg:py-10">
                    <div className="space-y-4">
                        <Notice type="success">{liveNotice}</Notice>
                        <Notice type="success">{notice}</Notice>
                        <Notice>{error}</Notice>
                    </div>
                    {detailTicket ? (
                        <TicketDetailPage
                            departments={knowledgeDepartments}
                            onBack={() => {
                                setDetailTicket(null);
                                setView("tickets");
                            }}
                            onDeleteReply={deleteTicketReply}
                            onLoadKnowledge={loadTicketKnowledge}
                            onReply={replyToTicket}
                            onUpdateReply={updateTicketReply}
                            ticket={detailTicket}
                        />
                    ) : loading ? (
                        <p className="rounded-2xl border border-dashed border-[#b9c9bf] px-5 py-12 text-center text-sm text-[#587068]">
                            Memuat data Management...
                        </p>
                    ) : view === "roles" ? (
                        <Roles />
                    ) : view === "activity" ? (
                        <ActivityLogs />
                    ) : view === "dashboard" ? (
                        <Dashboard
                            categories={categories}
                            data={dashboard}
                            filters={dashboardFilters}
                            onApplyFilters={applyDashboardFilters}
                            onViewTickets={() => setView("tickets")}
                        />
                    ) : view === "tickets" ? (
                        <Tickets
                            categories={categories}
                            categoryFilter={categoryFilter}
                            dateFrom={dateFrom}
                            dateTo={dateTo}
                            onApplyFilters={changeFilters}
                            onOpen={openTicket}
                            pagination={pagination}
                            responseFilter={responseFilter}
                            search={ticketSearch}
                            suggestions={suggestions}
                        />
                    ) : view === "knowledge" ? (
                        <MasterKnowledge categories={categories} departments={knowledgeDepartments} />
                    ) : view === "reports" ? (
                        <Reports categories={categories} />
                    ) : view === "knowledge-search-report" ? (
                        <KnowledgeSearchReport />
                    ) : view === "departments" ? (
                        <Departments
                            departments={departments}
                            onCreate={(form) =>
                                perform(
                                    () =>
                                        jsonRequest("/management/departments", {
                                            method: "POST",
                                            body: JSON.stringify(form),
                                        }),
                                    "Divisi berhasil ditambahkan.",
                                )
                            }
                            onUpdate={(department, changes) =>
                                perform(
                                    () =>
                                        jsonRequest(
                                            `/management/departments/${department.id}`,
                                            {
                                                method: "PATCH",
                                                body: JSON.stringify(changes),
                                            },
                                        ),
                                    "Divisi berhasil diperbarui.",
                                )
                            }
                        />
                    ) : view === "categories" ? (
                        <Categories
                            categories={categories}
                            onCreate={(form) =>
                                perform(
                                    () =>
                                        jsonRequest("/management/categories", {
                                            method: "POST",
                                            body: JSON.stringify(form),
                                        }),
                                    "Kategori berhasil ditambahkan.",
                                )
                            }
                            onUpdate={(category, changes) =>
                                perform(
                                    () =>
                                        jsonRequest(
                                            `/management/categories/${category.id}`,
                                            {
                                                method: "PATCH",
                                                body: JSON.stringify({
                                                    name: category.name,
                                                    description:
                                                        category.description,
                                                    is_active:
                                                        changes.is_active,
                                                }),
                                            },
                                        ),
                                    "Status kategori diperbarui.",
                                )
                            }
                        />
                    ) : (
                        <Accounts
                            categories={categories.filter(
                                (category) =>
                                    category.is_active &&
                                    category.name.toLocaleLowerCase("id-ID") !==
                                        "lainnya",
                            )}
                            onCreate={(form) =>
                                perform(
                                    () =>
                                        jsonRequest("/management/users", {
                                            method: "POST",
                                            body: JSON.stringify(form),
                                        }),
                                    "Akun management berhasil dibuat.",
                                )
                            }
                            onUpdate={(account, changes) =>
                                perform(
                                    () =>
                                        jsonRequest(
                                            `/management/users/${account.id}/access`,
                                            {
                                                method: "PATCH",
                                                body: JSON.stringify(changes),
                                            },
                                        ),
                                    "Akses akun berhasil diperbarui.",
                                )
                            }
                            roles={roles}
                            users={users}
                        />
                    )}
                </div>
            </div>
        </main>
    );
}
