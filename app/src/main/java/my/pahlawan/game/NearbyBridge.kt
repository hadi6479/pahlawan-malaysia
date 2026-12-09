package my.pahlawan.game

import android.webkit.JavascriptInterface
import android.webkit.WebView
import com.google.android.gms.nearby.Nearby
import com.google.android.gms.nearby.connection.AdvertisingOptions
import com.google.android.gms.nearby.connection.ConnectionInfo
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback
import com.google.android.gms.nearby.connection.ConnectionResolution
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo
import com.google.android.gms.nearby.connection.DiscoveryOptions
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback
import com.google.android.gms.nearby.connection.Payload
import com.google.android.gms.nearby.connection.PayloadCallback
import com.google.android.gms.nearby.connection.PayloadTransferUpdate
import com.google.android.gms.nearby.connection.Strategy
import org.json.JSONObject

/**
 * Jambatan antara JavaScript dan Google Nearby Connections (Bluetooth + WiFi Direct).
 * JS memanggil: AndroidNearby.host(nama), join(nama), send(teks), stop()
 * Android memanggil balik: window.nearbyEvent(jenis, data)
 */
class NearbyBridge(private val act: MainActivity, private val web: WebView) {

    private val client = Nearby.getConnectionsClient(act)
    private val serviceId = "my.pahlawan.game"
    private val strategy = Strategy.P2P_POINT_TO_POINT

    @Volatile private var endpoint: String? = null
    private var nick = "Pahlawan"
    private var requested = false

    fun emit(type: String, data: String = "") {
        val js = "window.nearbyEvent && window.nearbyEvent(${JSONObject.quote(type)}, ${JSONObject.quote(data)})"
        act.runOnUiThread { web.evaluateJavascript(js, null) }
    }

    private val payloadCb = object : PayloadCallback() {
        override fun onPayloadReceived(endpointId: String, payload: Payload) {
            val bytes = payload.asBytes() ?: return
            emit("message", String(bytes, Charsets.UTF_8))
        }
        override fun onPayloadTransferUpdate(endpointId: String, update: PayloadTransferUpdate) {}
    }

    private val connCb = object : ConnectionLifecycleCallback() {
        override fun onConnectionInitiated(endpointId: String, info: ConnectionInfo) {
            emit("status", "Menyambung dengan ${info.endpointName}...")
            client.acceptConnection(endpointId, payloadCb)
        }
        override fun onConnectionResult(endpointId: String, result: ConnectionResolution) {
            if (result.status.isSuccess) {
                endpoint = endpointId
                client.stopAdvertising()
                client.stopDiscovery()
                emit("connected")
            } else {
                requested = false
                emit("status", "Sambungan gagal. Cuba lagi.")
            }
        }
        override fun onDisconnected(endpointId: String) {
            if (endpointId == endpoint) {
                endpoint = null
                emit("disconnected")
            }
        }
    }

    private val discoveryCb = object : EndpointDiscoveryCallback() {
        override fun onEndpointFound(endpointId: String, info: DiscoveredEndpointInfo) {
            if (requested || endpoint != null) return
            requested = true
            emit("status", "Jumpa ${info.endpointName}. Menyambung...")
            client.requestConnection(nick, endpointId, connCb)
                .addOnFailureListener {
                    requested = false
                    emit("status", "Gagal menyambung: ${it.message}")
                }
        }
        override fun onEndpointLost(endpointId: String) {}
    }

    @JavascriptInterface
    fun host(name: String) {
        nick = name.ifBlank { "Pahlawan" }
        act.runOnUiThread {
            act.withNearbyPermissions {
                reset()
                client.startAdvertising(nick, serviceId, connCb, AdvertisingOptions.Builder().setStrategy(strategy).build())
                    .addOnSuccessListener { emit("status", "Menunggu lawan berdekatan... (Bluetooth & Lokasi mesti hidup)") }
                    .addOnFailureListener { emit("error", it.message ?: "Gagal mula hos") }
            }
        }
    }

    @JavascriptInterface
    fun join(name: String) {
        nick = name.ifBlank { "Pahlawan" }
        act.runOnUiThread {
            act.withNearbyPermissions {
                reset()
                client.startDiscovery(serviceId, discoveryCb, DiscoveryOptions.Builder().setStrategy(strategy).build())
                    .addOnSuccessListener { emit("status", "Mencari tuan rumah berdekatan...") }
                    .addOnFailureListener { emit("error", it.message ?: "Gagal mencari") }
            }
        }
    }

    @JavascriptInterface
    fun send(msg: String) {
        val id = endpoint ?: return
        client.sendPayload(id, Payload.fromBytes(msg.toByteArray(Charsets.UTF_8)))
    }

    @JavascriptInterface
    fun stop() {
        act.runOnUiThread { reset() }
    }

    private fun reset() {
        requested = false
        endpoint = null
        client.stopAdvertising()
        client.stopDiscovery()
        client.stopAllEndpoints()
    }

    fun shutdown() {
        try { reset() } catch (_: Exception) {}
    }
}
