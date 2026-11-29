package expo.modules.yumllysteps

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val TIMEOUT_MS = 4000L

/**
 * Reads the phone's hardware step counter: the total number of steps since the last reboot.
 * expo-sensors only reports steps taken while it is listening, which loses everything walked
 * while the app was closed. Needs the ACTIVITY_RECOGNITION permission on Android 10+.
 */
class StepCounterModule : Module() {
  private val handler = Handler(Looper.getMainLooper())

  // Stays registered while the app process lives, so the sensor keeps counting.
  private val keepAlive = object : SensorEventListener {
    override fun onSensorChanged(event: SensorEvent) = Unit
    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
  }
  private var keepingAlive = false

  private val sensorManager: SensorManager?
    get() = appContext.reactContext?.getSystemService(Context.SENSOR_SERVICE) as? SensorManager

  override fun definition() = ModuleDefinition {
    Name("YumllyStepCounter")

    /** Resolves { total, bootTime }, or null when there is no sensor or it stays silent. */
    AsyncFunction("read") { promise: Promise ->
      val manager = sensorManager
      val sensor = manager?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
      if (manager == null || sensor == null) {
        promise.resolve(null)
      } else {
        if (!keepingAlive) {
          keepingAlive = manager.registerListener(keepAlive, sensor, SensorManager.SENSOR_DELAY_NORMAL, handler)
        }

        // A fresh listener is handed the current value straight away on most phones.
        var settled = false
        var listener: SensorEventListener? = null
        val finish = { result: Map<String, Double>? ->
          if (!settled) {
            settled = true
            listener?.let { manager.unregisterListener(it) }
            promise.resolve(result)
          }
        }
        val once = object : SensorEventListener {
          override fun onSensorChanged(event: SensorEvent) {
            val bootTime = System.currentTimeMillis() - SystemClock.elapsedRealtime()
            finish(mapOf("total" to event.values[0].toDouble(), "bootTime" to bootTime.toDouble()))
          }

          override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
        }
        listener = once
        if (manager.registerListener(once, sensor, SensorManager.SENSOR_DELAY_FASTEST, handler)) {
          handler.postDelayed({ finish(null) }, TIMEOUT_MS)
        } else {
          handler.post { finish(null) }
        }
      }
    }.runOnQueue(expo.modules.kotlin.functions.Queues.MAIN)

    OnDestroy {
      if (keepingAlive) sensorManager?.unregisterListener(keepAlive)
      keepingAlive = false
    }
  }
}
