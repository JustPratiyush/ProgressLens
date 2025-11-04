"use client";

import { StudentProfile } from "@/components/students/student-profile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Brain } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export default function StudentProfileClient({ id }: { id: string }) {
  const { data, isLoading, error, mutate } = useSWR(
    `/api/students/${id}`,
    fetcher
  );
  const [prediction, setPrediction] = useState<any>(null);
  const [predicting, setPredicting] = useState(false);

  // Function to get neural network prediction
  async function getPrediction() {
    if (!data) return;

    setPredicting(true);
    try {
      // Convert student data to feature array (34 features in correct order)
      const features = [
        data.maritalStatus || 0,
        data.applicationMode || 0,
        data.applicationOrder || 0,
        data.course || 0,
        data.daytimeEveningAttendance || 0,
        data.previousQualification || 0,
        data.previousQualificationGrade || 0,
        data.nationality || 0,
        data.mothersQualification || 0,
        data.fathersQualification || 0,
        data.mothersOccupation || 0,
        data.fathersOccupation || 0,
        data.admissionGrade || 0,
        data.displaced || 0,
        data.educationalSpecialNeeds || 0,
        data.debtor || 0,
        data.tuitionFeesUpToDate || 0,
        data.gender || 0,
        data.scholarshipHolder || 0,
        data.ageAtEnrollment || 0,
        data.international || 0,
        data.curricularUnits1stSemCredited || 0,
        data.curricularUnits1stSemEnrolled || 0,
        data.curricularUnits1stSemEvaluations || 0,
        data.curricularUnits1stSemApproved || 0,
        data.curricularUnits1stSemGrade || 0,
        data.curricularUnits1stSemWithoutEvaluations || 0,
        data.curricularUnits2ndSemCredited || 0,
        data.curricularUnits2ndSemEnrolled || 0,
        data.curricularUnits2ndSemEvaluations || 0,
        data.curricularUnits2ndSemApproved || 0,
        data.curricularUnits2ndSemGrade || 0,
        data.curricularUnits2ndSemWithoutEvaluations || 0,
        data.unemploymentRate || 0,
        data.inflationRate || 0,
        data.gdp || 0,
      ];

      const response = await fetch("http://localhost:8000/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ features }),
      });

      const result = await response.json();
      setPrediction(result.prediction);
    } catch (error) {
      console.error("Prediction failed:", error);
    } finally {
      setPredicting(false);
    }
  }

  return (
    <div className="space-y-6">
      <StudentProfile
        loading={isLoading}
        error={!!error}
        student={data}
        onRefresh={mutate}
      />
      {/* Neural Network Prediction Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Brain className="h-5 w-5" />
            Neural Network Prediction
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!prediction ? (
            <Button onClick={getPrediction} disabled={predicting || !data}>
              {predicting ? "Analyzing..." : "Run Neural Network Analysis"}
            </Button>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    Predicted Outcome
                  </p>
                  <p className="text-2xl font-bold">
                    {prediction.predicted_class}
                  </p>
                </div>
                <Badge
                  variant={
                    prediction.risk_level === "High Risk"
                      ? "destructive"
                      : prediction.risk_level === "Medium Risk"
                      ? "default"
                      : "outline"
                  }
                >
                  {prediction.risk_level}
                </Badge>
              </div>

              <div>
                <p className="text-sm text-muted-foreground mb-2">
                  Confidence: {(prediction.confidence * 100).toFixed(1)}%
                </p>
                <div className="space-y-2">
                  {Object.entries(prediction.probabilities).map(
                    ([cls, prob]: [string, any]) => (
                      <div
                        key={cls}
                        className="flex items-center justify-between"
                      >
                        <span className="text-sm">{cls}</span>
                        <div className="flex items-center gap-2">
                          <div className="w-32 h-2 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-primary"
                              style={{ width: `${prob * 100}%` }}
                            />
                          </div>
                          <span className="text-sm text-muted-foreground w-12 text-right">
                            {(prob * 100).toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    )
                  )}
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPrediction(null);
                  getPrediction();
                }}
              >
                Re-analyze
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      // In the student profile component, display stored predictions
      {data?.neuralNetworkPrediction && (
        <Card>
          <CardHeader>
            <CardTitle>Stored Neural Network Prediction</CardTitle>
            <CardDescription>
              Last updated:{" "}
              {new Date(
                data.neuralNetworkPrediction.lastPredicted
              ).toLocaleString()}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground">
                  Predicted Outcome
                </p>
                <p className="text-2xl font-bold">
                  {data.neuralNetworkPrediction.predictedClass}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">
                  Confidence:{" "}
                  {(data.neuralNetworkPrediction.confidence * 100).toFixed(1)}%
                </p>
              </div>
              <Badge
                variant={
                  data.neuralNetworkPrediction.riskLevel === "High Risk"
                    ? "destructive"
                    : data.neuralNetworkPrediction.riskLevel === "Medium Risk"
                    ? "default"
                    : "outline"
                }
              >
                {data.neuralNetworkPrediction.riskLevel}
              </Badge>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
