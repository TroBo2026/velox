import SwiftUI

@main
struct VELOXApp: App {
    @StateObject private var recorder = RideRecorder()
    @StateObject private var watch = WatchConnectivityService()

    var body: some Scene {
        WindowGroup {
            RootView(recorder: recorder, watch: watch)
                .preferredColorScheme(.dark)
        }
    }
}
