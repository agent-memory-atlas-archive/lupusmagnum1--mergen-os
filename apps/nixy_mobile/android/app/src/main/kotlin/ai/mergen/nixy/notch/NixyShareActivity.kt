package ai.mergen.nixy.notch

import android.app.Activity
import android.content.Intent
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.Gravity
import android.view.View
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONObject

/**
 * Paylas menusunden "Mergen'e gonder": uygulamayi acmadan kucuk bir pencere. Metin ya da dosya(lar) PC'deki Mergen'e gider.
 * Eylemler: Ozetle / Not al / Yapilacak / Sor (kendi talimatinizi yazin). Dosyalar /api/attach ile yuklenir ve komuta [ek:...] olarak eklenir.
 */
class NixyShareActivity : Activity() {
    private val maxBytes = 20 * 1024 * 1024
    private lateinit var status: TextView
    private lateinit var reply: TextView
    private lateinit var instruction: EditText
    private var text = ""
    private val uris = ArrayList<Uri>()
    private val density get() = resources.displayMetrics.density
    private fun dp(v: Int) = (v * density).toInt()

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        setFinishOnTouchOutside(true)
        text = intent.getStringExtra(Intent.EXTRA_TEXT).orEmpty().trim().take(8000)
        @Suppress("DEPRECATION")
        when (intent.action) {
            Intent.ACTION_SEND -> (intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))?.let { uris.add(it) }
            Intent.ACTION_SEND_MULTIPLE -> intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris.addAll(it.take(5)) }
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(14), dp(16), dp(14))
            background = GradientDrawable().apply { setColor(0xFF080C13.toInt()); cornerRadius = dp(14).toFloat(); setStroke(dp(1), NixyNotchView.COLOR_CYAN) }
        }
        root.addView(tv("MERGEN'E GÖNDER", 11f, NixyNotchView.COLOR_CYAN, bold = true))
        val preview = buildString {
            if (text.isNotEmpty()) append(text.take(300)).append(if (text.length > 300) "…" else "")
            uris.forEach { if (isNotEmpty()) append("\n"); append("📎 ").append(nameOf(it)) }
        }.ifEmpty { "Paylaşılan içerik okunamadı" }
        root.addView(tv(preview, 13f, 0xFFF0F4F8.toInt()).apply { maxLines = 6; ellipsize = android.text.TextUtils.TruncateAt.END }, lp(8))
        instruction = EditText(this).apply {
            hint = "Ne yapayım? (isteğe bağlı)"
            setHintTextColor(NixyNotchView.COLOR_TEXT_MUTED); setTextColor(0xFFF0F4F8.toInt()); textSize = 14f
            background = GradientDrawable().apply { setColor(0xFF12161F.toInt()); cornerRadius = dp(8).toFloat() }
            setPadding(dp(10), dp(8), dp(10), dp(8)); minLines = 1; maxLines = 3
        }
        root.addView(instruction, lp(8))
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        row.addView(chip("Özetle") { send("Özetle") })
        if (text.isNotEmpty()) {
            row.addView(chip("Not al") { note("note") })
            row.addView(chip("Yapılacak") { note("todo") })
        }
        row.addView(chip("Sor") { send("Sor") })
        root.addView(row, lp(8))
        status = tv("", 12f, NixyNotchView.COLOR_EMERALD)
        root.addView(status, lp(6))
        reply = tv("", 13f, 0xFFF0F4F8.toInt()).apply { visibility = View.GONE }
        root.addView(ScrollView(this).apply { addView(reply); layoutParams = LinearLayout.LayoutParams(-1, dp(200)) }, lp(4))
        root.addView(tv("KAPAT", 12f, NixyNotchView.COLOR_TEXT_MUTED, bold = true).apply { gravity = Gravity.END; setOnClickListener { finish() } }, lp(6))
        setContentView(root)
        window.setLayout((resources.displayMetrics.widthPixels * 0.94f).toInt(), -2)
        window.setGravity(Gravity.CENTER)
        window.setBackgroundDrawableResource(android.R.color.transparent)
    }

    private fun lp(top: Int) = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(top) }
    private fun tv(t: String, size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
        this.text = t; textSize = size; setTextColor(color); if (bold) typeface = Typeface.DEFAULT_BOLD
    }
    private fun chip(label: String, click: () -> Unit) = tv(label, 13f, 0xFF010305.toInt(), bold = true).apply {
        setPadding(dp(14), dp(8), dp(14), dp(8))
        background = GradientDrawable().apply { setColor(NixyNotchView.COLOR_CYAN); cornerRadius = dp(16).toFloat() }
        layoutParams = LinearLayout.LayoutParams(-2, -2).apply { rightMargin = dp(8) }
        setOnClickListener { click() }
    }
    private fun say(m: String, ok: Boolean) { status.text = m; status.setTextColor(if (ok) NixyNotchView.COLOR_EMERALD else NixyNotchView.COLOR_CRIMSON) }

    private fun nameOf(u: Uri): String {
        try { contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) return it.getString(0) } } catch (_: Exception) {}
        return u.lastPathSegment ?: "dosya"
    }

    private fun note(kind: String) {
        val extra = instruction.text.toString().trim()
        val body = JSONObject().put("kind", kind).put("text", if (extra.isEmpty()) text else "$extra: $text")
        say("Kaydediliyor…", true)
        NixyApi.request(this, "POST", "/api/mobile/quick", body) { r ->
            if (r.ok) { say("Kaydedildi.", true); window.decorView.postDelayed({ finish() }, 900) } else say(r.error(), false)
        }
    }

    private fun send(verb: String) {
        val extra = instruction.text.toString().trim()
        val ask = when {
            extra.isNotEmpty() -> extra
            verb == "Özetle" -> "Şunu kısaca özetle:"
            else -> "Bunu incele ve ne yapılabileceğini söyle:"
        }
        say("Gönderiliyor…", true)
        Thread {
            val tokens = ArrayList<String>()
            for (u in uris) {
                val name = nameOf(u)
                val bytes = try { contentResolver.openInputStream(u)?.use { it.readBytes() } } catch (_: Exception) { null }
                if (bytes == null) { runOnUiThread { say("Dosya okunamadı: $name", false) }; return@Thread }
                if (bytes.size > maxBytes) { runOnUiThread { say("Dosya çok büyük (en çok 20 MB): $name", false) }; return@Thread }
                val latch = java.util.concurrent.CountDownLatch(1)
                var res: NixyApi.Result? = null
                NixyApi.raw(this, "POST", "/api/attach", bytes, "application/octet-stream",
                    mapOf("X-File-Name" to java.net.URLEncoder.encode(name, "UTF-8").replace("+", "%20")), 120000) { res = it; latch.countDown() }
                latch.await()
                val j = res?.json()
                if (res?.ok != true || j == null) { val m = res?.error() ?: "Yükleme başarısız"; runOnUiThread { say(m, false) }; return@Thread }
                tokens.add("[ek:${j.optString("id")} ${j.optString("name", name)}]")
            }
            val prompt = buildString {
                append(ask)
                if (text.isNotEmpty()) append("\n\n").append(text)
                if (tokens.isNotEmpty()) append("\n\n").append(tokens.joinToString(" "))
            }
            runOnUiThread {
                say("Mergen düşünüyor…", true)
                NixyApi.command(this, prompt, false) { r ->
                    say(if (r.ok) "Yanıt:" else "Hata", r.ok)
                    reply.text = NixyApi.replyText(r); reply.visibility = View.VISIBLE
                }
            }
        }.start()
    }
}
