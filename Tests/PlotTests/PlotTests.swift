// SPDX-License-Identifier: Apache-2.0
import Testing
@testable import Plot

@Test func packageNameIsSet() {
    #expect(Plot.packageName == "Swift-Plot")
}
