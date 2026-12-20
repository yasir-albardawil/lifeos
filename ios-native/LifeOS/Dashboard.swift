import SwiftUI
import Charts

struct Dashboard: View {
    @ObservedObject var store: LifeStore
    @Binding var source: Origin
    private var metrics: Metrics { Metrics(workouts: store.workouts(source), readings: store.readings(source)) }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(Date(), format: .dateTime.weekday(.wide).day().month(.wide)).font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                        Text("Your fitness").font(.largeTitle.bold())
                        Text("Your progress, at your own pace.").font(.subheadline).foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 4)
                    Image(systemName: "waveform.path.ecg")
                        .font(.title2.bold()).foregroundStyle(Palette.deep)
                        .frame(width: 54, height: 54).background(Palette.lime, in: RoundedRectangle(cornerRadius: 18))
                }
                StorageBanner(store: store)
                SourcePicker(source: $source)
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 145), spacing: 12)], spacing: 12) {
                    MetricTile(title: "Activity time", value: formatted(metrics.weeklyMinutes, digits: 0), unit: "min", symbol: "clock")
                    MetricTile(title: "Total distance", value: formatted(metrics.weeklyKM, digits: 2), unit: "km", symbol: "point.topleft.down.to.point.bottomright.curvepath")
                    MetricTile(title: "Walking pace", value: Metrics.paceLabel(metrics.walkingPace), unit: "min/km", symbol: "speedometer")
                    MetricTile(title: "Latest weight", value: formatted(metrics.latest(\.weight)), unit: "kg", symbol: "scalemass")
                    MetricTile(title: "Resting heart rate", value: formatted(metrics.latest(\.restingBPM), digits: 0), unit: "bpm", symbol: "heart")
                    MetricTile(title: "Latest sleep", value: formatted(metrics.latest(\.sleepHours)), unit: "h", symbol: "bed.double")
                }
                Text("Last 7 days for activity metrics • latest available body readings").font(.caption2).foregroundStyle(.secondary)
                GoalProgress(minutes: metrics.weeklyMinutes, target: store.data.targets.weeklyMinutes)
                Panel {
                    Text("Daily activity").font(.headline)
                    Chart(metrics.points) { point in
                        BarMark(x: .value("Day", point.date, unit: .day), y: .value("Minutes", point.minutes))
                            .foregroundStyle(Palette.accent.gradient)
                            .cornerRadius(5)
                    }.chartXAxis {
                        AxisMarks(values: .stride(by: .day)) { _ in
                            AxisValueLabel(format: .dateTime.weekday(.abbreviated))
                        }
                    }.frame(height: 180)
                    Text("Activity minutes • last 7 days").font(.caption).foregroundStyle(.secondary)
                }
                if !metrics.workouts.isEmpty {
                    Panel {
                        Text("Recent activity").font(.headline)
                        ForEach(metrics.workouts.prefix(3)) { item in WorkoutRow(item: item) }
                    }
                } else {
                    EmptyPanel(title: "No workouts yet", detail: "Add an activity or import your Apple Health data in Settings.")
                }
            }.padding(16)
        }.background(Palette.background).navigationTitle("LifeOS").navigationBarTitleDisplayMode(.inline)
    }
}

struct GoalProgress: View {
    let minutes: Double
    let target: Double
    private var ratio: Double { target > 0 ? max(0, min(1, minutes / target)) : 0 }
    var body: some View {
        HStack(spacing: 16) {
            VStack(alignment: .leading, spacing: 9) {
                Text("Weekly goal").font(.headline).foregroundStyle(.white)
                Text("\(formatted(minutes, digits: 0)) / \(formatted(target, digits: 0)) min")
                    .font(.title3.bold()).monospacedDigit().foregroundStyle(.white)
                Text("Last 7 days").font(.caption).foregroundStyle(.white.opacity(0.76))
            }
            Spacer(minLength: 0)
            ZStack {
                Circle().stroke(.white.opacity(0.15), lineWidth: 10)
                Circle().trim(from: 0, to: ratio).stroke(Palette.lime, style: StrokeStyle(lineWidth: 10, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                Text(ratio.formatted(.percent.precision(.fractionLength(0))))
                    .font(.title3.bold()).foregroundStyle(.white)
            }.frame(width: 82, height: 82).accessibilityLabel("Goal progress")
                .accessibilityValue(ratio.formatted(.percent))
        }.padding(20).frame(maxWidth: .infinity).background(Palette.deep, in: RoundedRectangle(cornerRadius: 22))
    }
}
