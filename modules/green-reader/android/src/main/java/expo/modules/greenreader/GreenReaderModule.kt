package expo.modules.greenreader

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class GreenReaderModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GreenReader")

    Function("startLiDAR") {
      return@Function "Android ARCore spatial engine officially engaged!"
    }
  }
}