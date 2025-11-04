"use client";

import { useState } from "react";
import useSWR, { mutate } from "swr";
import { FileUpload } from "@/components/upload/file-upload";
import { DataPreview } from "@/components/upload/data-preview";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useToast } from "@/hooks/use-toast";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Brain, Upload, Database } from "lucide-react";
import { Badge } from "@/components/ui/badge";

type ParsedRow = Record<string, string>;

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export default function UploadClient() {
  // Existing state
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [replaceAll, setReplaceAll] = useState(false);

  // Neural network prediction states
  const [predictionFile, setPredictionFile] = useState<File | null>(null);
  const [predicting, setPredicting] = useState(false);
  const [predictions, setPredictions] = useState<any>(null);

  // New: Combined upload with predictions
  const [uploadWithPredictions, setUploadWithPredictions] = useState(true);

  const { data: currentData } = useSWR("/api/dashboard", fetcher);
  const { toast } = useToast();

  // Existing upload handler
  async function handleUpload(file: File) {
    const text = await file.text();
    const lines = text.trim().split("\n");
    if (lines.length === 0) return;

    const headers = lines[0].split(",").map((h) => h.trim());
    const dataRows = lines.slice(1).map((line) => {
      const values = line.split(",").map((v) => v.trim());
      const row: ParsedRow = {};
      headers.forEach((header, i) => {
        row[header] = values[i] || "";
      });
      return row;
    });

    setColumns(headers);
    setRows(dataRows);
    setMapping({});
  }

  // UPDATED: Process upload with optional predictions
  async function processUpload() {
    setUploading(true);
    try {
      // Step 1: Upload to MongoDB (existing functionality)
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, mapping, replaceAll }),
      });

      if (!res.ok) throw new Error("Upload failed");
      const result = await res.json();

      toast({
        title: "Data uploaded to database",
        description: `${result.processed} student records have been added/updated.`,
      });

      // Step 2: If neural network predictions are enabled, run them
      if (uploadWithPredictions && rows.length > 0) {
        await runPredictionsOnUploadedData();
      }

      // Refresh all data
      await mutate("/api/dashboard");
      await mutate("/api/students");

      // Reset form
      setRows([]);
      setColumns([]);
      setMapping({});
      setReplaceAll(false);
    } catch (e: any) {
      toast({
        title: "Upload failed",
        description: e.message,
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  }

  // NEW: Run predictions and update MongoDB
  async function runPredictionsOnUploadedData() {
    try {
      // Convert uploaded rows to CSV format
      const csvContent = [
        columns.join(","),
        ...rows.map((row) => columns.map((col) => row[col] || "").join(",")),
      ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv" });
      const file = new File([blob], "upload.csv", { type: "text/csv" });

      // Call FastAPI for predictions
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("http://localhost:8000/predict/csv", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) throw new Error("Prediction failed");

      const result = await response.json();
      setPredictions(result);

      // Step 3: Update MongoDB with predictions
      await updateDatabaseWithPredictions(result);

      toast({
        title: "Predictions complete",
        description: `Neural network predictions saved for ${result.total_predictions} students.`,
      });
    } catch (error: any) {
      console.error("Prediction error:", error);
      toast({
        title: "Prediction warning",
        description: "Data uploaded but predictions failed.",
        variant: "default",
      });
    }
  }

  // NEW: Update MongoDB with neural network predictions
  async function updateDatabaseWithPredictions(predictionResult: any) {
    try {
      const response = await fetch("/api/students/predictions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          predictions: predictionResult.predictions,
          rows: rows,
        }),
      });

      if (!response.ok)
        throw new Error("Failed to update predictions in database");
    } catch (error) {
      console.error("Database update error:", error);
      throw error;
    }
  }

  // Standalone prediction function (for existing data)
  async function handleStandalonePrediction() {
    if (!predictionFile) return;

    setPredicting(true);
    try {
      const formData = new FormData();
      formData.append("file", predictionFile);

      const response = await fetch("http://localhost:8000/predict/csv", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) throw new Error("Prediction failed");

      const result = await response.json();
      setPredictions(result);

      toast({
        title: "Predictions Complete",
        description: `Successfully predicted outcomes for ${result.total_predictions} students.`,
      });
    } catch (error: any) {
      toast({
        title: "Prediction Failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setPredicting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <SidebarTrigger />
        <h1 className="text-2xl font-semibold tracking-tight">Upload Data</h1>
      </div>

      {/* Current Data Summary */}
      {currentData && (
        <Card>
          <CardHeader>
            <CardTitle>Current Data Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div>
                <span className="text-muted-foreground">Total Students</span>
                <div className="font-medium">{currentData.totalStudents}</div>
              </div>
              <div>
                <span className="text-muted-foreground">At Risk</span>
                <div className="font-medium text-yellow-600">
                  {currentData.atRiskCount}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Critical</span>
                <div className="font-medium text-red-600">
                  {currentData.criticalCount}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Recent Alerts</span>
                <div className="font-medium">
                  {currentData.recentAlerts?.length || 0}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Upload Section with Neural Network Integration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            Upload Student Data to Database
          </CardTitle>
          <CardDescription>
            Upload CSV file to MongoDB with optional neural network predictions
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <FileUpload
            acceptedTypes={[
              "text/csv",
              "application/vnd.ms-excel",
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ]}
            maxSize={2 * 1024 * 1024}
            onUpload={handleUpload}
          />

          {rows.length > 0 && (
            <>
              <DataPreview
                rows={rows.slice(0, 10)}
                columns={columns}
                mapping={mapping}
                onMappingChange={setMapping}
              />

              <div className="space-y-4">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="replaceAll"
                    checked={replaceAll}
                    onCheckedChange={(checked) =>
                      setReplaceAll(checked as boolean)
                    }
                  />
                  <Label htmlFor="replaceAll" className="text-sm">
                    Replace all existing data with this upload
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="withPredictions"
                    checked={uploadWithPredictions}
                    onCheckedChange={(checked) =>
                      setUploadWithPredictions(checked as boolean)
                    }
                  />
                  <Label
                    htmlFor="withPredictions"
                    className="text-sm flex items-center gap-2"
                  >
                    <Brain className="h-4 w-4" />
                    Run neural network predictions and save to database
                  </Label>
                </div>
              </div>

              <div className="flex justify-end">
                <Button onClick={processUpload} disabled={uploading}>
                  {uploading ? "Processing..." : "Process Upload"}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Standalone Prediction Section (for existing data) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Brain className="h-5 w-5" />
            Run Predictions on Existing Data
          </CardTitle>
          <CardDescription>
            Upload a CSV to get predictions without updating the database
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="prediction-csv">
              Upload CSV for Prediction Only
            </Label>
            <input
              id="prediction-csv"
              type="file"
              accept=".csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setPredictionFile(file);
              }}
              className="block w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
            <p className="text-sm text-muted-foreground mt-2">
              Get predictions without modifying the database
            </p>
          </div>

          <Button
            onClick={handleStandalonePrediction}
            disabled={!predictionFile || predicting}
          >
            {predicting ? "Predicting..." : "Run Predictions"}
          </Button>

          {/* Display prediction results */}
          {predictions && (
            <div className="mt-6 space-y-4">
              <h3 className="font-semibold">Prediction Results</h3>
              <div className="grid grid-cols-3 gap-4">
                {Object.entries(predictions.summary).map(
                  ([cls, count]: [string, any]) => (
                    <Card key={cls}>
                      <CardContent className="pt-6">
                        <p className="text-sm text-muted-foreground">{cls}</p>
                        <p className="text-2xl font-bold">{count}</p>
                      </CardContent>
                    </Card>
                  )
                )}
              </div>

              <Button
                variant="outline"
                onClick={() => {
                  // Download predictions as CSV
                  const csv = [
                    [
                      "Row",
                      "Predicted Class",
                      "Confidence",
                      "Risk Level",
                      ...Object.keys(predictions.predictions[0].probabilities),
                    ],
                    ...predictions.predictions.map((p: any) => [
                      p.row_index,
                      p.predicted_class,
                      p.confidence,
                      p.risk_level,
                      ...Object.values(p.probabilities),
                    ]),
                  ]
                    .map((row) => row.join(","))
                    .join("\n");

                  const blob = new Blob([csv], { type: "text/csv" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "predictions.csv";
                  a.click();
                }}
              >
                Download Predictions CSV
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
