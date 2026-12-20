import SwiftUI

struct GoalScreen: View {
    @ObservedObject var store: LifeStore
    @Binding var source: Origin
    @State private var minutes = ""
    @State private var distance = ""
    @State private var error = false
    @State private var saved = false
    private var metrics: Metrics { Metrics(workouts: store.workouts(source), readings: store.readings(source)) }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                SourcePicker(source: $source)
                GoalProgress(minutes: metrics.weeklyMinutes, target: store.data.targets.weeklyMinutes)
                Panel {
                    Text("Distance goal").font(.headline)
                    ProgressView(value: min(1, max(0, metrics.weeklyKM / store.data.targets.weeklyKM)))
                    Text("\(formatted(metrics.weeklyKM, digits: 2)) / \(formatted(store.data.targets.weeklyKM)) km")
                        .monospacedDigit().font(.subheadline)
                }
                Panel {
                    Text("Weekly targets").font(.headline)
                    Text("Set a sustainable target at your own pace.").foregroundStyle(.secondary).font(.caption)
                    TextField("Activity minutes", text: $minutes).keyboardType(.decimalPad)
                        .textFieldStyle(.roundedBorder).accessibilityIdentifier("goalMinutesField")
                    TextField("Distance (km)", text: $distance).keyboardType(.decimalPad).textFieldStyle(.roundedBorder)
                    Button(action: save) { Text("Save targets").frame(maxWidth: .infinity) }
                        .buttonStyle(.borderedProminent).accessibilityIdentifier("saveGoals").disabled(store.locked)
                    if saved { Label("Targets saved", systemImage: "checkmark.circle").font(.caption).foregroundStyle(Palette.accent) }
                }
            }.padding(16)
        }.background(Palette.background).navigationTitle("Goals")
            .onAppear { minutes = editText(store.data.targets.weeklyMinutes); distance = editText(store.data.targets.weeklyKM) }
            .alert("Enter valid weekly targets.", isPresented: $error) { Button("OK", role: .cancel) {} }
    }
    private func save() {
        guard let value = parseNumber(minutes), let km = parseNumber(distance) else { error = true; return }
        do { try store.setTargets(Targets(weeklyMinutes: value, weeklyKM: km)); saved = true }
        catch { self.error = true; saved = false }
    }
}
