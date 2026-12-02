package ai.mergen.nixy.notch

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLDecoder

/**
 * Kaplamanin, bildirimlerin ve paylasim ekraninin bilgisayardaki Mergen'e dogrudan (Flutter motoru acik olmasa da)
 * konusabilmesi icin kucuk HTTP istemcisi. Eslesme bilgisi (adres, cerez, CSRF) Flutter'dan [save] ile bu uygulamanin
 * ozel SharedPreferences alanina aktarilir. Yalniz kullanilan uclara gider: /api/mobile/..., /api/approvals, /command,
 * /api/stt, /api/attach, /auth/status. Her yazma isteginden once /auth/status ile cerez/CSRF tazelenir
 * (sunucu yeniden basladiysa guvenilir cihaz cerezi yeni oturum acar).
 */
object NixyApi {
    private const val PREFS = "nixy_notch_auth"
    private val main = Handler(Looper.getMainLooper())

    fun save(ctx: Context, host: String, port: Int, cookie: String?, csrf: String?) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("host", host).putInt("port", port)
            .putString("cookie", cookie ?: "").putString("csrf", csrf ?: "").apply()
    }

    fun isPaired(ctx: Context): Boolean =
        !ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("host", null).isNullOrEmpty()

    class Result(val code: Int, val body: String) {
        val ok get() = code in 200..299
        fun json(): JSONObject? = try { JSONObject(body) } catch (_: Exception) { null }
        fun error(): String {
            val j = json()
            val msg = j?.optString("message").orEmpty().ifEmpty { j?.optString("error").orEmpty() }
            return msg.ifEmpty { if (code == 0) "Bilgisayara ulaşılamadı" else "Hata ($code)" }
        }
    }

    /** JSON istegi. Arka planda calisir, sonucu ana is parcacigina doner. */
    fun request(ctx: Context, method: String, path: String, body: JSONObject?, done: (Result) -> Unit) =
        raw(ctx, method, path, body?.toString()?.toByteArray(), "application/json", emptyMap(), 8000, done)

    /** Modelli komut: yanit uzun surebilir. */
    fun command(ctx: Context, prompt: String, voice: Boolean, done: (Result) -> Unit) =
        raw(ctx, "POST", "/command", JSONObject().put("command", prompt).put("prompt", prompt).put("client", "nixy_mobile").put("voice", voice).toString().toByteArray(),
            "application/json", emptyMap(), 150000, done)

    /** Ham govde (ses, dosya eki). */
    fun raw(ctx: Context, method: String, path: String, body: ByteArray?, contentType: String, extra: Map<String, String>, readMs: Int, done: (Result) -> Unit) {
        val app = ctx.applicationContext
        Thread {
            val r = try { call(app, method, path, body, contentType, extra, readMs) } catch (_: Exception) { Result(0, "") }
            main.post { done(r) }
        }.start()
    }

    private fun call(ctx: Context, method: String, path: String, body: ByteArray?, ct: String, extra: Map<String, String>, readMs: Int): Result {
        val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val host = p.getString("host", null) ?: return Result(401, """{"error":"Önce uygulamada eşleştirin"}""")
        val base = "http://$host:${p.getInt("port", 3000)}"
        val jar = LinkedHashMap<String, String>()
        (p.getString("cookie", "") ?: "").split(';').forEach {
            val i = it.indexOf('='); if (i > 0) jar[it.substring(0, i).trim()] = it.substring(i + 1).trim()
        }
        if (method != "GET") exec(base, "GET", "/auth/status", null, ct, emptyMap(), jar, null, 6000)   // cerez + CSRF tazele
        val csrf = jar["mergen_csrf"]?.let { try { URLDecoder.decode(it, "UTF-8") } catch (_: Exception) { it } }
        val res = exec(base, method, path, body, ct, extra, jar, csrf, readMs)
        p.edit().putString("cookie", jar.entries.joinToString("; ") { it.key + "=" + it.value })
            .putString("csrf", csrf ?: "").apply()
        return res
    }

    private fun exec(base: String, method: String, path: String, body: ByteArray?, ct: String, extra: Map<String, String>,
                     jar: MutableMap<String, String>, csrf: String?, readMs: Int): Result {
        val c = URL(base + path).openConnection() as HttpURLConnection
        try {
            c.requestMethod = method; c.connectTimeout = 4000; c.readTimeout = readMs
            c.setRequestProperty("Accept", "application/json"); c.setRequestProperty("X-Requested-With", "NixyMobile")
            if (jar.isNotEmpty()) c.setRequestProperty("Cookie", jar.entries.joinToString("; ") { it.key + "=" + it.value })
            if (csrf != null && method != "GET") c.setRequestProperty("X-CSRF-Token", csrf)
            extra.forEach { (k, v) -> c.setRequestProperty(k, v) }
            if (body != null) {
                c.doOutput = true; c.setRequestProperty("Content-Type", ct); c.setFixedLengthStreamingMode(body.size)
                c.outputStream.use { it.write(body) }
            }
            val code = c.responseCode
            c.headerFields["Set-Cookie"]?.forEach {
                val kv = it.substringBefore(';'); val i = kv.indexOf('=')
                if (i > 0) { val v = kv.substring(i + 1).trim(); val k = kv.substring(0, i).trim(); if (v.isEmpty()) jar.remove(k) else jar[k] = v }
            }
            val stream = if (code in 200..399) c.inputStream else c.errorStream
            return Result(code, stream?.bufferedReader()?.use { it.readText() }.orEmpty())
        } finally { c.disconnect() }
    }

    /** /command yanitindan okunacak metni cikarir. */
    fun replyText(r: Result): String {
        if (!r.ok) return r.error()
        val j = r.json() ?: return r.body.take(1500)
        return j.optString("reply").ifEmpty { j.optString("message") }.ifEmpty { "Tamam." }.take(1500)
    }
}
