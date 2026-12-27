import groovy.json.JsonSlurper

fun Map<*, *>.entriesFor(key: String) = (get(key) as List<*>).map { it as Map<*, *> }

fun coordinates(entry: Map<*, *>): String {
	val pkg = entry["package"] as Map<*, *>
	check(pkg["ecosystem"] == "Maven") { "Unexpected package in OSV report: $pkg" }
	return "${pkg["name"]}:${pkg["version"]}"
}

val runtimeModules = configurations.named("runtimeClasspath").get().incoming.artifacts.resolvedArtifacts.map { artifacts ->
	artifacts.map {
		val id = it.id.componentIdentifier as ModuleComponentIdentifier
		"${id.group}:${id.module}:${id.version}"
	}.toSet()
}
val inventory = layout.buildDirectory.file("reports/cyclonedx-direct/bom.cdx.json")
val report = layout.buildDirectory.file("reports/osv.json")

tasks.register<Exec>("auditBackend") {
	group = "verification"
	description = "Scan the backend runtime SBOM with OSV-Scanner."
	dependsOn("cyclonedxDirectBom")
	executable = providers.environmentVariable("OSV_SCANNER").getOrElse("osv-scanner")
	args("scan", "source", "--all-packages", "--format", "json", "--output-file", report.get().asFile,
		inventory.get().asFile)
	isIgnoreExitValue = true

	doFirst {
		java.nio.file.Files.deleteIfExists(report.get().asFile.toPath())
		check(runtimeModules.get().isNotEmpty()) { "Empty runtime classpath" }
	}

	doLast {
		val result = executionResult.get()
		if (result.exitValue !in 0..1) result.assertNormalExitValue()
		val json = JsonSlurper().parse(report.get().asFile) as Map<*, *>
		val packages = json.entriesFor("results").flatMap { it.entriesFor("packages") }
		val scanned = packages.map(::coordinates).toSet()
		val expected = runtimeModules.get()
		val missing = expected - scanned
		check(missing.isEmpty()) { "Missing runtime dependencies in OSV report: $missing" }
		logger.lifecycle("OSV checked ${scanned.size} packages including all ${expected.size} runtime dependencies.")
		logger.lifecycle("Report: ${report.get().asFile}")
		val affected = packages.filterNot { (it["vulnerabilities"] as? List<*>).isNullOrEmpty() }
		affected.forEach {
			val ids = it.entriesFor("vulnerabilities").map { advisory -> advisory["id"] }
			logger.lifecycle("${coordinates(it)} $ids")
		}
		check(affected.isEmpty()) { "OSV found vulnerabilities in ${affected.size} packages" }
		result.assertNormalExitValue()
		logger.lifecycle("No known vulnerabilities found.")
	}
}
