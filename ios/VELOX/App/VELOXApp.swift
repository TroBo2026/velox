import SwiftUI

@main
struct VELOXApp: App {
    @StateObject private var watch: WatchConnectivityService
    private let recorder: RideRecorder

    @MainActor init() {
        let recorder = RideRecorder()
        self.recorder = recorder
        _watch = StateObject(wrappedValue: WatchConnectivityService(recorder: recorder))
    }

    var body: some Scene {
        WindowGroup {
            RootView(recorder: recorder, watch: watch)
                .preferredColorScheme(.dark)
        }
    }
}
