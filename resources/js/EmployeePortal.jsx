import { useCallback, useEffect, useRef, useState } from "react";
import Echo from "laravel-echo";
import Pusher from "pusher-js";
import Select from "react-select";
import { sanitizeResponseHtml } from "./sanitizeResponseHtml";

function formatDateTime(value) {
    if (!value) return null;

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;

    return new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
        timeZoneName: "short",
    }).format(date);
}

function Icon({ name, className = "h-5 w-5" }) {
    const paths = {
        arrow: <path d="M5 12h13m-5-5 5 5-5 5" />,
        plus: <path d="M12 5v14M5 12h14" />,
        ticket: (
            <>
                <path d="M4 5.5h16v4a2.5 2.5 0 0 0 0 5v4H4v-4a2.5 2.5 0 0 0 0-5v-4Z" />
                <path d="M13 8v8" />
            </>
        ),
        profile: (
            <>
                <circle cx="12" cy="8" r="3.25" />
                <path d="M5.5 20c.8-3.4 3.05-5.1 6.5-5.1s5.7 1.7 6.5 5.1" />
            </>
        ),
        file: (
            <>
                <path d="M6 3.5h8l4 4V20.5H6z" />
                <path d="M14 3.5v4h4M9 13h6M9 16h6" />
            </>
        ),
        back: <path d="m14 6-6 6 6 6" />,
    };

    return (
        <svg
            aria-hidden="true"
            className={className}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
        >
            {paths[name]}
        </svg>
    );
}

function BackButton({ onClick }) {
    return (
        <button
            aria-label="Kembali ke Swara Karyawan"
            className="session-back-button group inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#b7c9bf] bg-white px-3.5 py-2 text-sm font-semibold text-[#315b50] shadow-[0_1px_2px_rgba(24,63,55,0.08)] transition hover:border-[#315b50] hover:bg-[#edf3ee] hover:text-[#183f37] hover:shadow-[0_3px_8px_rgba(24,63,55,0.12)] active:translate-y-px focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#c96740]"
            onClick={onClick}
            type="button"
        >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#edf3ee] text-[#315b50] transition group-hover:bg-[#315b50] group-hover:text-white">
                <Icon name="back" className="h-4 w-4" />
            </span>
            <span className="sm:hidden">Kembali</span>
            <span className="hidden sm:inline">Kembali ke Swara Karyawan</span>
        </button>
    );
}

function RichTextEditor({ onChange }) {
    const editor = useRef(null);
    const applyFormat = (command) => {
        editor.current?.focus();
        document.execCommand(command, false);
        onChange(editor.current?.innerHTML ?? '');
    };

    return (
        <div className="overflow-hidden rounded-xl border border-[#aebfb6] bg-white focus-within:border-[#183f37] focus-within:ring-3 focus-within:ring-[#c9ddd1]">
            <div aria-label="Format teks" className="flex flex-wrap gap-1 border-b border-[#d4ddd6] bg-[#f3f8f3] p-2">
                <button aria-label="Tebal" className="min-h-9 min-w-9 rounded-lg px-2 text-sm font-bold text-[#315b50] hover:bg-[#dcebe1] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#c96740]" onMouseDown={(event) => event.preventDefault()} onClick={() => applyFormat('bold')} type="button">B</button>
                <button aria-label="Miring" className="min-h-9 min-w-9 rounded-lg px-2 text-sm italic text-[#315b50] hover:bg-[#dcebe1] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#c96740]" onMouseDown={(event) => event.preventDefault()} onClick={() => applyFormat('italic')} type="button">I</button>
                <button className="min-h-9 rounded-lg px-3 text-sm font-semibold text-[#315b50] hover:bg-[#dcebe1] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#c96740]" onMouseDown={(event) => event.preventDefault()} onClick={() => applyFormat('insertUnorderedList')} type="button">• Daftar</button>
                <button className="min-h-9 rounded-lg px-3 text-sm font-semibold text-[#315b50] hover:bg-[#dcebe1] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#c96740]" onMouseDown={(event) => event.preventDefault()} onClick={() => applyFormat('insertOrderedList')} type="button">1. Nomor</button>
            </div>
            <div aria-label="Pertanyaan atau suara" aria-multiline="true" className="min-h-48 px-3 py-3 text-sm font-normal leading-6 text-[#49665d] outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-[#9baebd]" contentEditable data-placeholder="Jelaskan kondisi saat ini, usulan perbaikan, serta manfaat yang diharapkan." onInput={(event) => onChange(event.currentTarget.innerHTML)} ref={editor} role="textbox" suppressContentEditableWarning />
        </div>
    );
}

function SuggestionSubmission({
    attachment,
    categories,
    fileInput,
    form,
    inputClass,
    message,
    onBack,
    onSubmit,
    setAttachment,
    setForm,
    submitting,
}) {
    const [mode, setMode] = useState("question");
    const [knowledgeArticles, setKnowledgeArticles] = useState([]);
    const [knowledgeCategory, setKnowledgeCategory] = useState("");
    const [knowledgeQuery, setKnowledgeQuery] = useState("");
    const [knowledgeCriteria, setKnowledgeCriteria] = useState(null);
    const [knowledgeLoading, setKnowledgeLoading] = useState(false);
    const [knowledgeError, setKnowledgeError] = useState("");
    const categoryOptions = categories.map((category) => ({
        value: category.id,
        label: category.name,
    }));
    const categorySelectStyles = {
        control: (base, state) => ({
            ...base,
            minHeight: "3rem",
            borderColor: state.isFocused ? "#183f37" : "#aebfb6",
            borderRadius: "0.75rem",
            boxShadow: state.isFocused ? "0 0 0 3px #c9ddd1" : "none",
            "&:hover": { borderColor: "#183f37" },
        }),
        menu: (base) => ({ ...base, zIndex: 20 }),
        option: (base, state) => ({
            ...base,
            backgroundColor: state.isSelected
                ? "#183f37"
                : state.isFocused
                  ? "#edf3ee"
                  : "white",
            color: state.isSelected ? "white" : "#183f37",
        }),
        menu: (base) => ({
            ...base,
            overflow: "hidden",
            border: "1px solid #b7c9bf",
            borderRadius: "0.75rem",
            boxShadow: "0 12px 28px rgba(24, 63, 55, 0.16)",
        }),
        menuList: (base) => ({
            ...base,
            maxHeight: "11rem",
            paddingTop: "0.25rem",
            paddingBottom: "0.25rem",
        }),
        menuPortal: (base) => ({ ...base, zIndex: 60 }),
    };
    const searchKnowledge = () => {
        if (!knowledgeQuery.trim()) {
            setKnowledgeCriteria(null);
            setKnowledgeArticles([]);
            setKnowledgeError("Masukkan kata kunci untuk mencari Knowledge.");
            return;
        }
        setKnowledgeCriteria({
            category: knowledgeCategory,
            query: knowledgeQuery.trim(),
        });
    };

    useEffect(() => {
        if (mode !== "knowledge" || !knowledgeCriteria) return undefined;

        const controller = new AbortController();
        const params = new URLSearchParams();
        if (knowledgeCriteria.category)
            params.set("category_id", knowledgeCriteria.category);
        params.set("q", knowledgeCriteria.query);
        setKnowledgeLoading(true);
        setKnowledgeError("");

        fetch(`/suggestions/knowledge?${params.toString()}`, {
            credentials: "same-origin",
            headers: { Accept: "application/json" },
            signal: controller.signal,
        })
            .then(async (response) => {
                const data = await response.json();
                if (!response.ok)
                    throw new Error(
                        data.message || "Knowledge tidak dapat dimuat.",
                    );
                setKnowledgeArticles(data.articles ?? []);
            })
            .catch((error) => {
                if (error.name !== "AbortError")
                    setKnowledgeError(error.message);
            })
            .finally(() => setKnowledgeLoading(false));

        return () => controller.abort();
    }, [knowledgeCriteria, mode]);

    return (
        <section className="mx-auto max-w-5xl px-5 py-8 sm:px-10 sm:py-12">
            <BackButton onClick={onBack} />
            <div className="mt-9 overflow-hidden rounded-[2rem] border border-[#162d5e] bg-[#0d1834] text-white shadow-[0_20px_55px_rgba(13,24,52,0.18)]">
                <div className="grid gap-6 p-7 sm:p-10 lg:grid-cols-[1fr_auto] lg:items-end">
                    <div>
                        <p className="text-xs font-bold tracking-[0.16em] text-[#ffe200]">
                            TIKET BARU
                        </p>
                        <h1 className="mt-3 font-serif text-4xl font-bold tracking-tight sm:text-5xl">
                            Sampaikan Suara Anda
                        </h1>
                        <p className="mt-4 max-w-xl text-sm leading-7 text-[#cdd6e9]">
                            Tuliskan hal yang ingin diperbaiki. Tiket akan
                            diteruskan kepada HR dan PIC yang sesuai.
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <span className="rounded-full border border-[#4f6fbd] bg-[#172a57] px-3 py-2 text-xs font-semibold text-[#dbe5ff]">
                            Tercatat sebagai tiket
                        </span>
                        <span className="rounded-full bg-[#ffe200] px-3 py-2 text-xs font-semibold text-[#17223d]">
                            Privasi terjaga
                        </span>
                    </div>
                </div>
            </div>
            {message && (
                <p className="mt-6 rounded-xl border border-[#e8c4b3] bg-[#fff4ee] px-4 py-3 text-sm text-[#8e4129]">
                    {message}
                </p>
            )}
            <form
                className="mt-6 rounded-[2rem] border border-[#d4ddd6] bg-[#fbfaf6] p-6 shadow-[0_15px_35px_rgba(43,65,57,0.06)] sm:p-10"
                onSubmit={onSubmit}
            >
                <fieldset>
                    <legend className="text-lg font-semibold text-[#183f37]">
                        Detail suara
                    </legend>
                    <p className="mt-1 text-sm leading-6 text-[#587068]">
                        Berikan konteks secukupnya agar tim dapat menilai dan
                        menindaklanjuti suara Anda.
                    </p>
                    <div className="mt-7 grid gap-6">
                        <div aria-label="Pilihan layanan" className="grid grid-cols-2 gap-2 rounded-xl bg-[#edf3ee] p-1.5">
                            <button aria-pressed={mode === "question"} className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition ${mode === "question" ? "bg-[#183f37] text-white" : "text-[#315b50] hover:bg-white"}`} onClick={() => setMode("question")} type="button">Pertanyaan</button>
                            <button aria-pressed={mode === "knowledge"} className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition ${mode === "knowledge" ? "bg-[#183f37] text-white" : "text-[#315b50] hover:bg-white"}`} onClick={() => { setMode("knowledge"); setKnowledgeCriteria(null); setKnowledgeArticles([]); setKnowledgeError(""); }} type="button">Knowledge</button>
                        </div>
                        {mode === "knowledge" ? (
                            <section className="rounded-xl border border-[#d4ddd6] bg-white p-5">
                                <h2 className="font-semibold text-[#183f37]">Cari Knowledge</h2>
                                <p className="mt-1 text-sm leading-6 text-[#587068]">Masukkan kata kunci untuk melihat pertanyaan serta jawaban. Kategori bersifat opsional untuk mempersempit hasil.</p>
                                <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                                    <input
                                        className={inputClass}
                                        onChange={(event) => {
                                            setKnowledgeQuery(event.target.value);
                                            setKnowledgeCriteria(null);
                                            setKnowledgeArticles([]);
                                        }}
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
                                    <Select
                                        aria-label="Filter kategori Knowledge"
                                        isClearable
                                        isSearchable
                                        maxMenuHeight={176}
                                        menuPlacement="auto"
                                        menuPortalTarget={document.body}
                                        menuPosition="fixed"
                                        noOptionsMessage={() => "Kategori tidak ditemukan"}
                                        onChange={(option) => {
                                            setKnowledgeCategory(option?.value ?? "");
                                            setKnowledgeCriteria(null);
                                            setKnowledgeArticles([]);
                                        }}
                                        options={categoryOptions}
                                        placeholder="Semua kategori"
                                        styles={categorySelectStyles}
                                        value={categoryOptions.find((option) => option.value === knowledgeCategory) ?? null}
                                    />
                                    <button
                                        className="min-h-12 rounded-xl bg-[#183f37] px-5 text-sm font-semibold text-white hover:bg-[#315b50] disabled:cursor-not-allowed disabled:opacity-60"
                                        disabled={!knowledgeQuery.trim()}
                                        onClick={searchKnowledge}
                                        type="button"
                                    >
                                        Cari
                                    </button>
                                </div>
                                {knowledgeError ? (
                                    <p className="mt-4 rounded-xl border border-[#e8c4b3] bg-[#fff4ee] px-4 py-3 text-sm text-[#8e4129]">
                                        {knowledgeError}
                                    </p>
                                ) : knowledgeLoading ? (
                                    <p className="mt-4 text-sm text-[#587068]">Memuat Knowledge...</p>
                                ) : knowledgeCriteria && knowledgeArticles.length ? (
                                    <div className="mt-4 grid gap-3">
                                        {knowledgeArticles.map((article) => (
                                            <details
                                                className="group rounded-xl border border-[#d4ddd6] bg-[#fbfaf6]"
                                                key={article.id}
                                            >
                                                <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-4 px-4 py-3 font-semibold text-[#183f37] marker:content-none">
                                                    <span>{(article.title || article.question).replaceAll("&nbsp;", " ")}</span>
                                                    <span aria-hidden="true" className="text-xl text-[#315b50] group-open:hidden">+</span>
                                                    <span aria-hidden="true" className="hidden text-xl text-[#315b50] group-open:inline">−</span>
                                                </summary>
                                                <div className="border-t border-[#e0e7e1] px-4 py-4">
                                                    {article.title && (
                                                        <p className="text-sm font-bold leading-6 text-[#183f37]">{article.question.replaceAll("&nbsp;", " ")}</p>
                                                    )}
                                                    <div
                                                        className={`${article.title ? "mt-3" : ""} text-sm leading-6 text-[#49665d] [&_blockquote]:border-l-4 [&_blockquote]:border-[#aebfb6] [&_blockquote]:pl-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[#d4ddd6] [&_td]:p-2 [&_th]:border [&_th]:border-[#d4ddd6] [&_th]:bg-[#edf3ee] [&_th]:p-2 [&_ul]:list-disc [&_ul]:pl-6`}
                                                        dangerouslySetInnerHTML={{
                                                            __html: sanitizeResponseHtml(article.answer),
                                                        }}
                                                    />
                                                    {article.tags?.length > 0 && (
                                                        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                                                            <span className="font-semibold text-[#587068]">
                                                                Tag:
                                                            </span>
                                                            {article.tags.map((tag) => (
                                                                <span
                                                                    className="rounded-full bg-[#edf3ee] px-2.5 py-1 font-semibold text-[#315b50]"
                                                                    key={tag.id}
                                                                >
                                                                    {tag.name}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </details>
                                        ))}
                                    </div>
                                ) : knowledgeCriteria ? (
                                    <p className="mt-4 text-sm text-[#587068]">Belum ada Knowledge yang sesuai dengan pencarian Anda.</p>
                                ) : (
                                    <p className="mt-4 text-sm text-[#587068]">Masukkan kata kunci, lalu pilih Cari untuk melihat Knowledge. Pilih kategori bila ingin mempersempit hasil.</p>
                                )}
                            </section>
                        ) : <>
                        <div className="grid gap-2 text-sm font-semibold">
                            <label htmlFor="suggestion-category">
                                Kategori{" "}
                                <span className="text-[#b55234]">*</span>
                            </label>
                            <Select
                                aria-label="Kategori suara"
                                inputId="suggestion-category"
                                instanceId="suggestion-category"
                                isClearable
                                isSearchable
                                noOptionsMessage={() =>
                                    "Kategori tidak ditemukan"
                                }
                                onChange={(option) =>
                                    setForm({
                                        ...form,
                                        category: option?.value ?? "",
                                    })
                                }
                                options={categoryOptions}
                                placeholder="Pilih atau cari kategori suara"
                                styles={categorySelectStyles}
                                value={
                                    categoryOptions.find(
                                        (option) =>
                                            option.value === form.category,
                                    ) ?? null
                                }
                            />
                        </div>
                        <label className="grid gap-2 text-sm font-semibold">
                            <span>
                                Judul Pertanyaan{" "}
                                <span className="text-[#b55234]">*</span>
                            </span>
                            <input
                                className={inputClass}
                                maxLength="120"
                                placeholder="Contoh: Perbaikan sistem peminjaman ruang rapat"
                                value={form.title}
                                onChange={(event) =>
                                    setForm({
                                        ...form,
                                        title: event.target.value,
                                    })
                                }
                            />
                        </label>
                        <label className="grid gap-2 text-sm font-semibold">
                            <span>
                                Pertanyaan Karyawan{" "}
                                <span className="text-[#b55234]">*</span>
                            </span>
                            <textarea
                                className={`${inputClass} min-h-44 resize-y py-3`}
                                maxLength="2000"
                                onChange={(event) =>
                                    setForm({ ...form, details: event.target.value })
                                }
                                placeholder="Jelaskan kondisi saat ini, usulan perbaikan, serta manfaat yang diharapkan."
                                value={form.details}
                            />
                            <span className="text-right text-xs font-normal text-[#6c8179]">
                                {form.details.length}/2000 karakter
                            </span>
                        </label>
                        </>}
                    </div>
                </fieldset>
                {mode === "question" && (
                    <>
                <div className="mt-9 grid gap-6 border-t border-[#e0e7e1] pt-8 lg:grid-cols-2">
                    <div>
                        <p className="text-lg font-semibold">
                            Lampiran pendukung
                        </p>
                        <p className="mt-1 text-sm leading-6 text-[#587068]">
                            Tambahkan PDF, Word, atau gambar hingga 5 MB bila
                            membantu menjelaskan suara.
                        </p>
                        <input
                            accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                            ref={fileInput}
                            className="sr-only"
                            id="attachment"
                            type="file"
                            onChange={(event) =>
                                setAttachment(event.target.files?.[0] ?? null)
                            }
                        />
                        <label
                            className="mt-4 flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-[#9eb9aa] bg-[#f3f8f3] px-4 py-4 text-sm font-medium text-[#315b50] transition hover:bg-[#e7f1e8]"
                            htmlFor="attachment"
                        >
                            <Icon name="file" className="h-5 w-5 shrink-0" />
                            {attachment?.name || "Pilih file pendukung"}
                        </label>
                    </div>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-[#f5eff9] p-5">
                        <input
                            checked={form.anonymous}
                            className="mt-0.5 h-5 w-5 accent-[#a40054]"
                            type="checkbox"
                            onChange={(event) =>
                                setForm({
                                    ...form,
                                    anonymous: event.target.checked,
                                })
                            }
                        />
                        <span>
                            <span className="block font-semibold text-[#371a55]">
                                Kirim secara anonim
                            </span>
                            <span className="mt-2 block text-sm leading-6 text-[#69577a]">
                                Identitas tidak disimpan pada tiket. Simpan
                                nomor tiket dan token pelacakan yang tampil
                                setelah pengiriman.
                            </span>
                        </span>
                    </label>
                </div>
                <div className="mt-9 flex flex-col-reverse gap-3 border-t border-[#e0e7e1] pt-6 sm:flex-row sm:items-center sm:justify-between">
                    <p className="max-w-md text-xs leading-5 text-[#6c8179]">
                        Dengan mengirim tiket, Anda menyetujui proses peninjauan
                        sesuai kebijakan internal perusahaan.
                    </p>
                    <div className="flex gap-3">
                        <button
                            className="min-h-11 rounded-xl px-4 text-sm font-semibold text-[#587068] hover:bg-[#edf3ee]"
                            onClick={onBack}
                            type="button"
                        >
                            Batal
                        </button>
                        <button
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0d1834] px-5 text-sm font-semibold text-white hover:bg-[#17346f] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#c96740] disabled:cursor-not-allowed disabled:opacity-60"
                            disabled={submitting}
                            type="submit"
                        >
                            {submitting ? "Menyimpan..." : "Kirim tiket"}{" "}
                            <Icon name="arrow" className="h-4 w-4" />
                        </button>
                    </div>
                </div>
                    </>
                )}
            </form>
        </section>
    );
}

function TicketInbox({
    onBack,
    onCreate,
    selectedTicket,
    setSelectedTicket,
    tickets,
}) {
    const today = new Date().toLocaleDateString("sv-SE", {
        timeZone: "Asia/Jakarta",
    });
    const [query, setQuery] = useState("");
    const [dateFrom, setDateFrom] = useState(today);
    const [dateTo, setDateTo] = useState(today);
    const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
    const anonymousCount = tickets.filter((item) => item.is_anonymous).length;
    const filteredTickets = tickets.filter((item) => {
        const haystack =
            `${item.ticket_number} ${item.title} ${item.category?.name ?? ""}`.toLowerCase();
        const submittedDate = item.submitted_at?.slice(0, 10) ?? "";
        const isWithinDateRange =
            (!dateFrom || submittedDate >= dateFrom) &&
            (!dateTo || submittedDate <= dateTo);

        return (
            isWithinDateRange && haystack.includes(query.trim().toLowerCase())
        );
    });
    const ticket =
        filteredTickets.find((item) => item.id === selectedTicket) ??
        filteredTickets[0];

    return (
        <section className="ticket-inbox mx-auto max-w-7xl px-5 py-8 sm:px-10 sm:py-12">
            <BackButton onClick={onBack} />
            <div className="ticket-inbox-heading mt-10 flex flex-wrap items-end justify-between gap-5">
                <div>
                    <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                        RIWAYAT SAYA
                    </p>
                    <h1 className="mt-3 font-serif text-4xl font-bold">
                        Tiket &amp; respons
                    </h1>
                    <p className="mt-3 text-sm leading-6 text-[#587068]">
                        {tickets.length} tiket tersimpan. Pilih tiket untuk
                        membaca detail dan responsnya.
                    </p>
                </div>
                <button
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#c96740]"
                    onClick={onCreate}
                    type="button"
                >
                    <Icon name="plus" className="h-4 w-4" /> Buat tiket
                </button>
            </div>

            <div className="ticket-summary mt-7 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#d4ddd6] bg-[#fbfaf6] px-5 py-4">
                    <p className="text-xs font-semibold text-[#6c8179]">
                        Total tiket
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#183f37]">
                        {tickets.length}
                    </p>
                </div>
                <div className="rounded-2xl border border-[#ded3eb] bg-[#faf7fd] px-5 py-4">
                    <p className="text-xs font-semibold text-[#69577a]">
                        Dikirim anonim
                    </p>
                    <p className="mt-1 font-serif text-3xl font-bold text-[#5a1240]">
                        {anonymousCount}
                    </p>
                </div>
            </div>

            <div className="ticket-workspace mt-8 grid gap-5 lg:grid-cols-[minmax(19rem,0.8fr)_minmax(0,1.2fr)] lg:items-start">
                <aside className="ticket-list-panel rounded-[1.75rem] border border-[#d4ddd6] bg-[#fbfaf6] p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-4">
                        <h2 className="font-serif text-2xl font-bold">
                            Daftar tiket
                        </h2>
                        <span className="rounded-full bg-[#edf3ee] px-3 py-1 text-xs font-bold text-[#315b50]">
                            {filteredTickets.length} tampil
                        </span>
                    </div>
                    <div className="ticket-filters mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                        <label className="grid gap-1.5 text-xs font-semibold text-[#49665d]">
                            Cari tiket
                            <input
                                className="min-h-11 rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal outline-none focus:border-[#183f37] focus:ring-3 focus:ring-[#c9ddd1]"
                                onChange={(event) =>
                                    setQuery(event.target.value)
                                }
                                placeholder="Nomor, judul, kategori"
                                value={query}
                            />
                        </label>
                        <div className="ticket-date-range grid w-full min-w-0 grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-2 lg:col-span-1">
                            <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[#49665d]">
                                Dari tanggal
                                <input
                                    className="min-h-11 min-w-0 w-full rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal outline-none focus:border-[#183f37] focus:ring-3 focus:ring-[#c9ddd1]"
                                    max={dateTo || undefined}
                                    onChange={(event) =>
                                        setDateFrom(event.target.value)
                                    }
                                    type="date"
                                    value={dateFrom}
                                />
                            </label>
                            <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[#49665d]">
                                Sampai tanggal
                                <input
                                    className="min-h-11 min-w-0 w-full rounded-xl border border-[#aebfb6] bg-white px-3 text-sm font-normal outline-none focus:border-[#183f37] focus:ring-3 focus:ring-[#c9ddd1]"
                                    min={dateFrom || undefined}
                                    onChange={(event) =>
                                        setDateTo(event.target.value)
                                    }
                                    type="date"
                                    value={dateTo}
                                />
                            </label>
                        </div>
                    </div>
                    <button
                        className="mt-3 min-h-10 text-left text-xs font-semibold text-[#315b50] hover:text-[#183f37] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#c96740]"
                        onClick={() => {
                            setDateFrom("");
                            setDateTo("");
                        }}
                        type="button"
                    >
                        Tampilkan semua tanggal
                    </button>
                    <div className="ticket-list-scroll mt-5 grid max-h-[30rem] gap-2 overflow-y-auto pr-1 lg:max-h-[calc(100vh-20rem)]">
                        {filteredTickets.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-[#b9c9bf] px-4 py-8 text-center text-sm leading-6 text-[#587068]">
                                Tidak ada tiket yang sesuai dengan pencarian
                                atau filter.
                            </p>
                        ) : (
                            filteredTickets.map((item) => (
                                <button
                                    aria-pressed={ticket?.id === item.id}
                                    className={`ticket-row w-full rounded-xl border p-4 text-left transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#c96740] ${ticket?.id === item.id ? "border-[#315b50] bg-[#edf3ee]" : "border-[#e0e7e1] bg-white hover:border-[#9bb2a5] hover:bg-[#f7faf7]"}`}
                                    key={item.id}
                                    onClick={() => {
                                        setSelectedTicket(item.id);
                                        setMobileDetailOpen(true);
                                    }}
                                    type="button"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <p className="text-[0.68rem] font-bold tracking-wide text-[#b55234]">
                                            {item.ticket_number}
                                        </p>
                                        <span
                                            className={`shrink-0 rounded-full px-2 py-1 text-[0.65rem] font-bold ${item.is_anonymous ? "bg-[#f5eff9] text-[#6b1742]" : "bg-[#edf3ee] text-[#315b50]"}`}
                                        >
                                            {item.is_anonymous
                                                ? "Anonim"
                                                : "Tidak anonim"}
                                        </span>
                                    </div>
                                    <p className="mt-2 line-clamp-2 font-semibold text-[#183f37]">
                                        {item.title}
                                    </p>
                                    <p className="mt-3 text-xs text-[#587068]">
                                        {item.category?.name}
                                    </p>
                                </button>
                            ))
                        )}
                    </div>
                </aside>
                {ticket ? (
                    <article
                        className={`ticket-detail-panel ${mobileDetailOpen ? "mobile-detail-open" : "mobile-detail-closed"} rounded-[1.75rem] border border-[#d4ddd6] bg-[#fbfaf6] p-6 sm:p-8 lg:sticky lg:top-6`}
                    >
                        <button
                            className="mobile-back-to-list inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#315b50] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#c96740]"
                            onClick={() => setMobileDetailOpen(false)}
                            type="button"
                        >
                            <Icon name="back" className="h-4 w-4" /> Kembali ke
                            daftar
                        </button>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <p className="text-xs font-bold tracking-wide text-[#b55234]">
                                {ticket.ticket_number}
                            </p>
                            <span
                                className={`rounded-full px-3 py-1 text-xs font-bold ${ticket.is_anonymous ? "bg-[#f5eff9] text-[#6b1742]" : "bg-[#edf3ee] text-[#315b50]"}`}
                            >
                                {ticket.is_anonymous
                                    ? "Dikirim anonim"
                                    : "Dikirim melalui akun"}
                            </span>
                        </div>
                        <h2 className="mt-3 font-serif text-3xl font-bold leading-tight">
                            {ticket.title}
                        </h2>
                        {formatDateTime(ticket.submitted_at) && (
                            <p className="mt-2 text-xs text-[#6c8179]">
                                Dikirim pada {formatDateTime(ticket.submitted_at)}
                            </p>
                        )}
                        <div className="mt-6 border-y border-[#e0e7e1] py-5">
                            <p className="text-sm">
                                <span className="block text-xs text-[#6c8179]">
                                    Kategori
                                </span>
                                <span className="mt-1 block font-semibold">
                                    {ticket.category?.name}
                                </span>
                            </p>
                        </div>
                <div className="mt-6 text-sm leading-7 text-[#49665d] [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6" dangerouslySetInnerHTML={{ __html: ticket.details }} />
                        {ticket.attachments?.map((attachment) => (
                            <a
                                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#edf3ee] px-3 py-2 text-sm font-semibold text-[#315b50] hover:bg-[#dcebe1] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#c96740]"
                                href={attachment.url_system}
                                key={attachment.id}
                                rel="noreferrer"
                                target="_blank"
                            >
                                <Icon name="file" className="h-4 w-4" />
                                Buka {attachment.original_name}
                            </a>
                        ))}
                        <div className="mt-8 border-t border-[#e0e7e1] pt-6">
                            <h3 className="font-semibold">
                                Respons Management
                            </h3>
                            {ticket.messages?.length ? (
                                <div className="mt-3 grid gap-3">
                                    {ticket.messages.map((message) => (
                                        <article
                                            className="rounded-xl border border-[#d4ddd6] bg-white p-4"
                                            key={message.id}
                                        >
                                            <p className="text-xs font-bold text-[#315b50]">
                                                {message.sender?.first_name ??
                                                    "Management"}{" "}
                                                {message.sender?.last_name ??
                                                    ""}
                                            </p>
                                            {formatDateTime(message.created_at) && (
                                                <p className="mt-1 text-xs text-[#6c8179]">
                                                    Direspons pada {formatDateTime(message.created_at)}
                                                </p>
                                            )}
                                            <div
                                                className="mt-2 text-sm leading-6 text-[#587068] [&_blockquote]:border-l-4 [&_blockquote]:border-[#aebfb6] [&_blockquote]:pl-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[#d4ddd6] [&_td]:p-2 [&_th]:border [&_th]:border-[#d4ddd6] [&_th]:bg-[#edf3ee] [&_th]:p-2 [&_ul]:list-disc [&_ul]:pl-6"
                                                dangerouslySetInnerHTML={{
                                                    __html: sanitizeResponseHtml(message.body),
                                                }}
                                            />
                                            {message.departments?.length > 0 && (
                                                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                                                    <span className="font-semibold text-[#587068]">
                                                        Divisi terkait:
                                                    </span>
                                                    {message.departments.map((department) => (
                                                        <span
                                                            className="rounded-full bg-[#edf3ee] px-2.5 py-1 font-semibold text-[#315b50]"
                                                            key={department.id}
                                                        >
                                                            {department.name}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </article>
                                    ))}
                                </div>
                            ) : (
                                <p className="mt-3 text-sm leading-6 text-[#587068]">
                                    Belum ada respons dari Management.
                                </p>
                            )}
                        </div>
                    </article>
                ) : (
                    <article className="rounded-[1.75rem] border border-dashed border-[#b9c9bf] bg-[#fbfaf6] px-6 py-16 text-center">
                        <h2 className="font-serif text-2xl font-bold">
                            Pilih tiket
                        </h2>
                        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-[#587068]">
                            Pilih satu tiket dari daftar untuk melihat
                            detailnya.
                        </p>
                    </article>
                )}
            </div>
        </section>
    );
}

export default function EmployeePortal({ onUserUpdated, user }) {
    const [page, setPage] = useState("home");
    const [tickets, setTickets] = useState([]);
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [message, setMessage] = useState("");
    const [attachment, setAttachment] = useState("");
    const [form, setForm] = useState({
        category: "",
        title: "",
        details: "",
        anonymous: false,
    });
    const [categories, setCategories] = useState([]);
    const [submitting, setSubmitting] = useState(false);
    const [claim, setClaim] = useState({ ticketNumber: "", trackingToken: "" });
    const [claiming, setClaiming] = useState(false);
    const [profile, setProfile] = useState({
        first_name: user.first_name ?? "",
        last_name: user.last_name ?? "",
    });
    const [profileMessage, setProfileMessage] = useState("");
    const [profileSaving, setProfileSaving] = useState(false);
    const fileInput = useRef(null);
    const submissionId = useRef(null);

    const refreshTickets = useCallback(async () => {
        const response = await fetch("/suggestions", {
            credentials: "same-origin",
            headers: { Accept: "application/json" },
        });
        if (!response.ok) return;

        const items = (await response.json()).suggestions ?? [];
        setTickets(items);
        setSelectedTicket((current) =>
            items.some((ticket) => ticket.id === current)
                ? current
                : (items[0]?.id ?? null),
        );
    }, []);

    const moveTo = (nextPage) => {
        setPage(
            nextPage === "new"
                ? "form"
                : nextPage === "tickets"
                  ? "ticket-inbox"
                  : nextPage,
        );
        setMessage("");
    };

    useEffect(() => {
        if (page === "tickets") setPage("ticket-inbox");
    }, [page]);

    useEffect(() => {
        const headers = { Accept: "application/json" };

        fetch("/suggestions/categories", {
            credentials: "same-origin",
            headers,
        }).then(async (categoryResponse) => {
            if (categoryResponse.ok)
                setCategories((await categoryResponse.json()).categories ?? []);
        });
        refreshTickets();
    }, [refreshTickets]);

    useEffect(() => {
        if (!import.meta.env.VITE_REVERB_APP_KEY) return undefined;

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
            .listen(".ticket.updated", refreshTickets);

        return () => {
            channel.stopListening(".ticket.updated");
            echo.disconnect();
        };
    }, [refreshTickets, user.id]);

    const submitTicket = async (event) => {
        event.preventDefault();
        if (!form.category || !form.title.trim() || !form.details.trim()) {
            setMessage(
                "Lengkapi kategori, judul, dan isi suara terlebih dahulu.",
            );
            return;
        }
        setSubmitting(true);
        setMessage("");
        const payload = new FormData();
        payload.append("category_id", form.category);
        submissionId.current ??= crypto.randomUUID();
        payload.append("client_request_id", submissionId.current);
        payload.append("title", form.title.trim());
        payload.append("details", form.details.trim());
        payload.append("is_anonymous", form.anonymous ? "1" : "0");
        if (attachment) payload.append("attachment", attachment);

        try {
            const response = await fetch("/suggestions", {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    Accept: "application/json",
                    "X-CSRF-TOKEN":
                        document.querySelector('meta[name="csrf-token"]')
                            ?.content ?? "",
                },
                body: payload,
            });
            const data = await response.json();
            if (!response.ok)
                throw new Error(
                    Object.values(data.errors ?? {})
                        .flat()
                        .join(" ") ||
                        data.message ||
                        "Suara tidak dapat disimpan.",
                );

            const ticket = data.suggestion;
            setTickets((items) => [ticket, ...items]);
            setSelectedTicket(ticket.id);
            setForm({ category: "", title: "", details: "", anonymous: false });
            submissionId.current = null;
            setAttachment(null);
            if (fileInput.current) fileInput.current.value = "";
            setPage("ticket-inbox");
            setMessage(
                `Tiket ${ticket.ticket_number} telah disimpan.${ticket.is_anonymous ? ` Simpan token pelacakan: ${data.tracking_token}` : ""}`,
            );
        } catch (exception) {
            setMessage(exception.message);
        } finally {
            setSubmitting(false);
        }
    };

    const claimAnonymousTicket = async (event) => {
        event.preventDefault();
        setClaiming(true);
        setMessage("");

        try {
            const response = await fetch("/suggestions/claim-anonymous", {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                    "X-CSRF-TOKEN":
                        document.querySelector('meta[name="csrf-token"]')
                            ?.content ?? "",
                },
                body: JSON.stringify({
                    ticket_number: claim.ticketNumber.trim(),
                    tracking_token: claim.trackingToken.trim(),
                }),
            });
            const data = await response.json();
            if (!response.ok)
                throw new Error(
                    Object.values(data.errors ?? {})
                        .flat()
                        .join(" ") ||
                        data.message ||
                        "Tiket anonim tidak dapat dihubungkan.",
                );

            setTickets((items) => [data.suggestion, ...items]);
            setSelectedTicket(data.suggestion.id);
            setClaim({ ticketNumber: "", trackingToken: "" });
            setMessage(data.message);
        } catch (exception) {
            setMessage(exception.message);
        } finally {
            setClaiming(false);
        }
    };

    const saveProfile = async (event) => {
        event.preventDefault();
        setProfileSaving(true);
        setProfileMessage("");

        try {
            const response = await fetch("/auth/profile", {
                method: "PATCH",
                credentials: "same-origin",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                    "X-CSRF-TOKEN":
                        document.querySelector('meta[name="csrf-token"]')
                            ?.content ?? "",
                },
                body: JSON.stringify(profile),
            });
            const data = await response.json();
            if (!response.ok)
                throw new Error(
                    Object.values(data.errors ?? {})
                        .flat()
                        .join(" ") ||
                        data.message ||
                        "Profil tidak dapat disimpan.",
                );

            setProfile({
                first_name: data.user.first_name,
                last_name: data.user.last_name,
            });
            onUserUpdated(data.user);
            setProfileMessage(data.message);
        } catch (exception) {
            setProfileMessage(exception.message);
        } finally {
            setProfileSaving(false);
        }
    };

    const ticket = tickets.find((item) => item.id === selectedTicket);
    const inputClass =
        "min-h-12 rounded-xl border border-[#aebfb6] bg-white px-3 font-normal outline-none focus:border-[#183f37] focus:ring-3 focus:ring-[#c9ddd1]";

    return (
        <main className="employee-portal min-h-screen bg-[#f5f1e8] text-[#183f37]">
            {page === "home" && (
                <section className="min-h-screen px-5 py-8 sm:px-10 sm:py-12 lg:px-16 lg:py-16">
                    <div className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-7xl gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:gap-20">
                        <div>
                            <div className="flex items-center gap-3">
                                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#183f37] font-serif text-xl font-bold text-white">
                                    S
                                </span>
                                <span className="font-serif text-xl font-bold">
                                    Swara Karyawan
                                </span>
                            </div>
                            <p className="mt-16 text-sm font-semibold tracking-[0.16em] text-[#b55234]">
                                RUANG SUARA INTERNAL
                            </p>
                            <h1 className="mt-5 max-w-xl font-serif text-5xl font-bold leading-[0.96] tracking-tight sm:text-6xl">
                                Satu Tempat untuk Menyampaikan Suara
                            </h1>
                            <p className="mt-7 max-w-md text-base leading-8 text-[#587068]">
                                Suara Anda masuk sebagai tiket agar HR dan PIC
                                dapat memberi respons serta tindak lanjut yang
                                jelas.
                            </p>
                            <button
                                className="mt-9 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#315b50] hover:text-[#183f37] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#c96740]"
                                onClick={() => moveTo("profile")}
                                type="button"
                            >
                                <Icon name="profile" className="h-4 w-4" />{" "}
                                Kelola profil karyawan
                            </button>
                        </div>
                        <div className="grid gap-5">
                            <button
                                className="group relative min-h-64 overflow-hidden rounded-[2rem] bg-[#183f37] p-7 text-left text-white shadow-[0_18px_45px_rgba(24,63,55,0.18)] transition hover:-translate-y-1 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#c96740] sm:p-9"
                                onClick={() => moveTo("new")}
                                type="button"
                            >
                                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#e6b49f] text-[#183f37]">
                                    <Icon name="plus" className="h-7 w-7" />
                                </span>
                                <p className="mt-8 font-serif text-3xl font-bold">
                                    Kirim suara
                                </p>
                                <p className="mt-3 max-w-sm text-sm leading-6 text-[#cfddd4]">
                                    Buat tiket untuk ide, kendala, atau usulan
                                    perubahan di tempat kerja.
                                </p>
                                <span className="absolute bottom-8 inline-flex items-center gap-2 text-sm font-semibold text-[#f3c2aa]">
                                    Buat tiket baru{" "}
                                    <Icon
                                        name="arrow"
                                        className="h-4 w-4 transition group-hover:translate-x-1"
                                    />
                                </span>
                                <span
                                    aria-hidden="true"
                                    className="absolute -bottom-14 -right-9 h-40 w-40 rounded-full border-[1.5rem] border-[#e6b49f]/30"
                                />
                            </button>
                            <button
                                className="group relative min-h-64 overflow-hidden rounded-[2rem] border border-[#d4ddd6] bg-[#fbfaf6] p-7 text-left shadow-[0_18px_45px_rgba(43,65,57,0.07)] transition hover:-translate-y-1 hover:border-[#9eb5a8] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#c96740] sm:p-9"
                                onClick={() => moveTo("tickets")}
                                type="button"
                            >
                                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#dcebe1] text-[#315b50]">
                                    <Icon name="ticket" className="h-7 w-7" />
                                </span>
                                <p className="mt-8 font-serif text-3xl font-bold">
                                    Tiket &amp; respons
                                </p>
                                <p className="mt-3 max-w-sm text-sm leading-6 text-[#587068]">
                                    Periksa status tiket dan jawaban dari HR
                                    atau PIC perusahaan.
                                </p>
                                <span className="absolute bottom-8 inline-flex items-center gap-2 text-sm font-semibold text-[#315b50]">
                                    Lihat tiket saya{" "}
                                    <Icon
                                        name="arrow"
                                        className="h-4 w-4 transition group-hover:translate-x-1"
                                    />
                                </span>
                                <span
                                    aria-hidden="true"
                                    className="absolute -bottom-12 -right-8 h-32 w-32 rounded-full bg-[#e7eee8]"
                                />
                            </button>
                        </div>
                    </div>
                </section>
            )}

            {page === "form" && (
                <SuggestionSubmission
                    attachment={attachment}
                    categories={categories}
                    fileInput={fileInput}
                    form={form}
                    inputClass={inputClass}
                    message={message}
                    onBack={() => moveTo("home")}
                    onSubmit={submitTicket}
                    setAttachment={setAttachment}
                    setForm={setForm}
                    submitting={submitting}
                />
            )}

            {page === "ticket-inbox" && (
                <TicketInbox
                    onBack={() => moveTo("home")}
                    onCreate={() => moveTo("new")}
                    selectedTicket={selectedTicket}
                    setSelectedTicket={setSelectedTicket}
                    tickets={tickets}
                />
            )}

            {page === "tickets" && (
                <section className="mx-auto max-w-6xl px-5 py-8 sm:px-10 sm:py-12">
                    <BackButton onClick={() => moveTo("home")} />
                    <div className="mt-12 flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <p className="text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                                RIWAYAT SAYA
                            </p>
                            <h1 className="mt-3 font-serif text-4xl font-bold">
                                Tiket &amp; respons
                            </h1>
                        </div>
                        <button
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#183f37] px-4 text-sm font-semibold text-white hover:bg-[#315b50]"
                            onClick={() => moveTo("new")}
                            type="button"
                        >
                            <Icon name="plus" className="h-4 w-4" /> Buat tiket
                        </button>
                    </div>
                    {message && (
                        <p className="mt-6 rounded-xl border border-[#b7d2be] bg-[#edf7ef] px-4 py-3 text-sm text-[#255a37]">
                            {message}
                        </p>
                    )}
                    {tickets.length === 0 ? (
                        <div className="mt-8 rounded-[2rem] border border-dashed border-[#b9c9bf] bg-[#fbfaf6] px-6 py-16 text-center">
                            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#dcebe1] text-[#315b50]">
                                <Icon name="ticket" />
                            </span>
                            <h2 className="mt-5 font-serif text-2xl font-bold">
                                Belum ada tiket
                            </h2>
                            <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-[#587068]">
                                Tiket yang Anda buat akan muncul di sini bersama
                                respons perusahaan.
                            </p>
                        </div>
                    ) : (
                        <div className="mt-8 grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
                            <div className="space-y-3">
                                {tickets.map((item) => (
                                    <button
                                        className={`w-full rounded-2xl border p-5 text-left transition ${selectedTicket === item.id ? "border-[#315b50] bg-[#edf3ee]" : "border-[#d4ddd6] bg-[#fbfaf6] hover:border-[#9bb2a5]"}`}
                                        key={item.id}
                                        onClick={() =>
                                            setSelectedTicket(item.id)
                                        }
                                        type="button"
                                    >
                                        <p className="text-xs font-bold tracking-wide text-[#b55234]">
                                            {item.ticket_number}
                                        </p>
                                        <p className="mt-2 font-semibold">
                                            {item.title}
                                        </p>
                                        <p className="mt-3 flex flex-wrap gap-x-2 gap-y-1 text-sm text-[#587068]">
                                            <span>{item.category?.name}</span>
                                            <span aria-hidden="true">·</span>
                                            <span className="font-semibold text-[#9b482c]">
                                                {item.status}
                                            </span>
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${item.is_anonymous ? "bg-[#f5eff9] text-[#6b1742]" : "bg-[#edf3ee] text-[#315b50]"}`}
                                            >
                                                {item.is_anonymous
                                                    ? "Anonim"
                                                    : "Tidak anonim"}
                                            </span>
                                        </p>
                                    </button>
                                ))}
                            </div>
                            {ticket && (
                                <article className="rounded-[2rem] border border-[#d4ddd6] bg-[#fbfaf6] p-6 sm:p-8">
                                    <p className="text-xs font-bold tracking-wide text-[#b55234]">
                                        {ticket.ticket_number}
                                    </p>
                                    <h2 className="mt-2 font-serif text-3xl font-bold">
                                        {ticket.title}
                                    </h2>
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
                                                Status pengiriman
                                            </span>
                                            <span className="mt-1 block font-semibold">
                                                {ticket.is_anonymous
                                                    ? "Anonim"
                                                    : "Tidak anonim"}
                                            </span>
                                        </p>
                                    </div>
                                    <div className="mt-6 text-sm leading-7 text-[#49665d] [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6" dangerouslySetInnerHTML={{ __html: ticket.details }} />
                                    {ticket.attachments?.[0] && (
                                        <p className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#edf3ee] px-3 py-2 text-sm text-[#315b50]">
                                            <Icon
                                                name="file"
                                                className="h-4 w-4"
                                            />
                                            {
                                                ticket.attachments[0]
                                                    .original_name
                                            }
                                        </p>
                                    )}
                                    <div className="mt-8 border-t border-[#e0e7e1] pt-6">
                                        <h3 className="font-semibold">
                                            Respons tiket
                                        </h3>
                                        <p className="mt-3 text-sm leading-6 text-[#587068]">
                                            Tiket telah diterima dan akan
                                            ditinjau oleh tim yang bertanggung
                                            jawab.
                                        </p>
                                    </div>
                                </article>
                            )}
                        </div>
                    )}
                </section>
            )}

            {page === "profile" && (
                <section className="mx-auto max-w-3xl px-5 py-8 sm:px-10 sm:py-12">
                    <BackButton onClick={() => moveTo("home")} />
                    <p className="mt-12 text-sm font-semibold tracking-[0.14em] text-[#b55234]">
                        AKUN KARYAWAN
                    </p>
                    <h1 className="mt-3 font-serif text-4xl font-bold">
                        Profil Anda
                    </h1>
                    <p className="mt-3 text-sm leading-7 text-[#587068]">
                        Perbarui nama yang ditampilkan pada tiket tanpa opsi
                        anonim.
                    </p>
                    <form
                        className="mt-8 rounded-[2rem] border border-[#d4ddd6] bg-[#fbfaf6] p-6 shadow-[0_15px_35px_rgba(43,65,57,0.06)] sm:p-9"
                        onSubmit={saveProfile}
                    >
                        <div className="grid gap-6 sm:grid-cols-2">
                            <label className="grid gap-2 text-sm font-semibold">
                                Nama depan
                                <input
                                    className={inputClass}
                                    maxLength="100"
                                    onChange={(event) =>
                                        setProfile({
                                            ...profile,
                                            first_name: event.target.value,
                                        })
                                    }
                                    required
                                    value={profile.first_name}
                                />
                            </label>
                            <label className="grid gap-2 text-sm font-semibold">
                                Nama belakang
                                <input
                                    className={inputClass}
                                    maxLength="100"
                                    onChange={(event) =>
                                        setProfile({
                                            ...profile,
                                            last_name: event.target.value,
                                        })
                                    }
                                    required
                                    value={profile.last_name}
                                />
                            </label>
                            <label className="grid gap-2 text-sm font-semibold sm:col-span-2">
                                Email kerja
                                <input
                                    className={`${inputClass} cursor-not-allowed bg-[#f2f4f2]`}
                                    disabled
                                    readOnly
                                    type="email"
                                    value={user.email}
                                />
                                <span className="text-xs font-normal text-[#587068]">
                                    Untuk perubahan email, hubungi Super Admin
                                    agar verifikasi email tetap aman.
                                </span>
                            </label>
                        </div>
                        {profileMessage && (
                            <p
                                className={`mt-6 rounded-xl px-4 py-3 text-sm ${profileMessage === "Profil berhasil disimpan." ? "bg-[#edf7ef] text-[#255a37]" : "bg-[#fff4ee] text-[#8e4129]"}`}
                            >
                                {profileMessage}
                            </p>
                        )}
                        <button
                            className="mt-8 min-h-11 rounded-xl bg-[#183f37] px-5 text-sm font-semibold text-white hover:bg-[#315b50] disabled:cursor-not-allowed disabled:opacity-60"
                            disabled={profileSaving}
                            type="submit"
                        >
                            {profileSaving ? "Menyimpan..." : "Simpan profil"}
                        </button>
                    </form>
                </section>
            )}
        </main>
    );
}
