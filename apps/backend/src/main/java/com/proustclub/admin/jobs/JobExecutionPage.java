package com.proustclub.admin.jobs;

import java.util.List;

public record JobExecutionPage(List<JobExecutionView> results, long total, int page, int size) {}
