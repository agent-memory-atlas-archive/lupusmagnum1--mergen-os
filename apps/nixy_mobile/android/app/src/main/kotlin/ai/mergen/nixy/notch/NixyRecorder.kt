package ai.mergen.nixy.notch

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import androidx.core.content.ContextCompat
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** 16 kHz tek kanal WAV kaydi (en cok 60 sn). Izin yoksa baslamaz; izin yalniz uygulama icinden istenebilir. */
class NixyRecorder(private val ctx: Context) {
    private var rec: AudioRecord? = null
    private var thread: Thread? = null
    @Volatile private var running = false
    private val pcm = ByteArrayOutputStream()

    fun hasPermission() = ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    fun start(): Boolean {
        if (running || !hasPermission()) return false
        val rate = 16000
        val min = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        if (min <= 0) return false
        val r = try { AudioRecord(MediaRecorder.AudioSource.MIC, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, min * 2) } catch (_: Exception) { return false }
        if (r.state != AudioRecord.STATE_INITIALIZED) { r.release(); return false }
        pcm.reset(); rec = r; running = true; r.startRecording()
        val buf = ByteArray(min)
        thread = Thread {
            val t0 = System.currentTimeMillis()
            while (running && System.currentTimeMillis() - t0 < 60000) { val n = r.read(buf, 0, buf.size); if (n > 0) synchronized(pcm) { pcm.write(buf, 0, n) } }
        }.also { it.start() }
        return true
    }

    /** Kaydi bitirir, WAV baytlarini doner (cok kisaysa null). */
    fun stop(): ByteArray? {
        if (!running) return null
        running = false
        try { thread?.join(500) } catch (_: Exception) {}
        try { rec?.stop() } catch (_: Exception) {}
        rec?.release(); rec = null
        val data = synchronized(pcm) { pcm.toByteArray() }
        if (data.size < 16000) return null   // < 0,5 sn
        val h = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
        h.put("RIFF".toByteArray()).putInt(36 + data.size).put("WAVE".toByteArray()).put("fmt ".toByteArray())
        h.putInt(16).putShort(1).putShort(1).putInt(16000).putInt(32000).putShort(2).putShort(16)
        h.put("data".toByteArray()).putInt(data.size)
        return h.array() + data
    }

    val isRecording get() = running
}
