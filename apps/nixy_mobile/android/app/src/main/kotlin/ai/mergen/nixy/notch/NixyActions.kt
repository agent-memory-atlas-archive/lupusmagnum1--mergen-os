package ai.mergen.nixy.notch

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.RemoteInput
import org.json.JSONObject

/**
 * Bildirim eylemleri: kalici bildirimden "Sor" / "Not al" yazisi ve onay bildirimindeki "Onayla" / "Reddet".
 * Hepsi Flutter motoru olmadan, dogrudan [NixyApi] ile bilgisayardaki Mergen'e gider.
 */
class NixyActionReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val pending = goAsync()
        val done = { pending.finish() }
        when (intent.action) {
            NixyActions.ACT_ASK, NixyActions.ACT_NOTE -> {
                val text = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(NixyActions.KEY_TEXT)?.toString()?.trim().orEmpty()
                if (text.length < 2) { done(); return }
                if (intent.action == NixyActions.ACT_NOTE) {
                    NixyApi.request(ctx, "POST", "/api/mobile/quick", JSONObject().put("kind", "note").put("text", text)) { r ->
                        NixyActions.result(ctx, "Not", if (r.ok) "Kaydedildi." else r.error()); done() }
                } else {
                    NixyActions.result(ctx, "Mergen düşünüyor…", text, silent = true)
                    NixyApi.command(ctx, text, false) { r -> NixyActions.result(ctx, "Mergen", NixyApi.replyText(r)); done() }
                }
            }
            NixyActions.ACT_APPROVE, NixyActions.ACT_REJECT -> {
                val id = intent.getIntExtra(NixyActions.EXTRA_ID, -1)
                if (id < 0) { done(); return }
                val action = if (intent.action == NixyActions.ACT_APPROVE) "approve" else "reject"
                NixyActions.decide(ctx, id, action) { msg -> NixyActions.cancel(ctx, NixyActions.approvalNotifId(id)); NixyActions.result(ctx, "Onay", msg); done() }
            }
            else -> done()
        }
    }
}

object NixyActions {
    const val ACT_ASK = "ai.mergen.nixy.ASK"
    const val ACT_NOTE = "ai.mergen.nixy.NOTE"
    const val ACT_APPROVE = "ai.mergen.nixy.APPROVE"
    const val ACT_REJECT = "ai.mergen.nixy.REJECT"
    const val KEY_TEXT = "text"
    const val EXTRA_ID = "approval_id"
    const val CH_RESULT = "nixy_results"
    const val CH_APPROVAL = "nixy_approvals"
    private const val RESULT_ID = 202611

    fun approvalNotifId(id: Int) = 300000 + id

    fun ensureChannels(ctx: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val m = ctx.getSystemService(NotificationManager::class.java) ?: return
        m.createNotificationChannel(NotificationChannel(CH_RESULT, "Nixy yanıtları", NotificationManager.IMPORTANCE_DEFAULT))
        m.createNotificationChannel(NotificationChannel(CH_APPROVAL, "Nixy onay istekleri", NotificationManager.IMPORTANCE_HIGH).apply {
            lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
        })
    }

    private fun broadcast(ctx: Context, action: String, req: Int, id: Int = -1, mutable: Boolean = false): PendingIntent {
        val i = Intent(ctx, NixyActionReceiver::class.java).setAction(action).putExtra(EXTRA_ID, id)
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (mutable && Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else PendingIntent.FLAG_IMMUTABLE)
        return PendingIntent.getBroadcast(ctx, req, i, flags)
    }

    /** Kalici bildirime eklenecek yazi eylemleri. */
    fun addReplyActions(ctx: Context, b: NotificationCompat.Builder): NotificationCompat.Builder {
        fun act(label: String, hint: String, action: String, req: Int) = NotificationCompat.Action.Builder(
            android.R.drawable.ic_menu_edit, label, broadcast(ctx, action, req, mutable = true)
        ).addRemoteInput(RemoteInput.Builder(KEY_TEXT).setLabel(hint).build()).setAllowGeneratedReplies(false).build()
        return b.addAction(act("Sor", "Mergen'e sor", ACT_ASK, 11)).addAction(act("Not al", "Not yaz", ACT_NOTE, 12))
    }

    /** Yanit / sonuc bildirimi (uzun metin acilinca gorunur). */
    fun result(ctx: Context, title: String, text: String, silent: Boolean = false) {
        ensureChannels(ctx)
        val n = NotificationCompat.Builder(ctx, CH_RESULT).setSmallIcon(android.R.drawable.ic_menu_compass)
            .setContentTitle(title).setContentText(text.take(120)).setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setAutoCancel(true).setOnlyAlertOnce(true).apply { if (silent) setSilent(true) }.build()
        try { ctx.getSystemService(NotificationManager::class.java)?.notify(RESULT_ID, n) } catch (_: Exception) {}
    }

    fun cancel(ctx: Context, id: Int) { try { ctx.getSystemService(NotificationManager::class.java)?.cancel(id) } catch (_: Exception) {} }

    /** Yeni onay istegi: kilit ekraninda yalniz "onay bekliyor" gorunur (arac ayrintisi kilit acilinca). */
    fun approvalNotice(ctx: Context, id: Int, tool: String?) {
        ensureChannels(ctx)
        val pub = NotificationCompat.Builder(ctx, CH_APPROVAL).setSmallIcon(android.R.drawable.ic_dialog_alert).setContentTitle("Mergen: onay bekliyor").build()
        val n = NotificationCompat.Builder(ctx, CH_APPROVAL).setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("Onay bekliyor (#$id)").setContentText(tool ?: "Mergen bir işlem için onayınızı istiyor")
            .setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(pub).setAutoCancel(true)
            .addAction(android.R.drawable.checkbox_on_background, "Onayla", broadcast(ctx, ACT_APPROVE, 20 + (id % 1000), id))
            .addAction(android.R.drawable.ic_delete, "Reddet", broadcast(ctx, ACT_REJECT, 2000 + (id % 1000), id)).build()
        try { ctx.getSystemService(NotificationManager::class.java)?.notify(approvalNotifId(id), n) } catch (_: Exception) {}
    }

    /** Onay/ret. Sunucu bazi onaylari telefonda reddeder (bilgisayarda onaylanmali / parmak izi): ileti aynen gosterilir. */
    fun decide(ctx: Context, id: Int, action: String, done: (String) -> Unit) {
        NixyApi.request(ctx, "POST", "/api/approvals/$id/$action", JSONObject()) { r ->
            done(if (r.ok) (if (action == "approve") "Onaylandı ✓" else "Reddedildi") else r.error())
        }
    }
}
